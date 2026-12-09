import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import * as fs from 'fs'
import * as path from 'path'
import type { GameUpdateDiffSpec } from '@shared/types'

// Electron dialog/app 모킹
vi.mock('electron', () => ({
  app: {
    getPath: vi.fn().mockReturnValue(path.resolve(process.cwd(), 'temp-test-dir'))
  },
  dialog: {
    showSaveDialog: vi.fn()
  }
}))

import { dialog } from 'electron'
import {
  exportDiffSpecWithDialog,
  getDefaultExportDirectory,
  loadDiffSpecFromFile,
  saveDiffSpecsBatch,
  saveDiffSpecToFile,
  validateDiffSpec
} from './diffSpecExporter'

describe('DiffSpecExporter (변경 명세서 저장 및 내보내기 서비스)', () => {
  const testDir = path.resolve(process.cwd(), 'scratch', 'test-diff-specs')

  const validSpec: GameUpdateDiffSpec = {
    noticeId: 18274,
    noticeTitle: '[업데이트] 2026년 10월 보스 리워드 개편 안내',
    noticeDate: '2026-10-01',
    noticeUrl: 'https://maplestory.nexon.com/News/Notice/18274',
    generatedAt: '2026-10-02T15:00:00.000Z',
    matchedCategories: ['boss_price'],
    changes: [
      {
        category: 'boss_price',
        action: 'update',
        target: { name: '검은 마법사', difficulty: '익스트림' },
        currentValue: 8_740_000_000,
        newValue: 5_680_000_000,
        reason: '결정석 판매 가격 조정'
      }
    ],
    summary: '감지된 변경점: 1건 (검은 마법사(익스트림))'
  }

  beforeEach(() => {
    if (!fs.existsSync(testDir)) {
      fs.mkdirSync(testDir, { recursive: true })
    }
  })

  afterEach(() => {
    if (fs.existsSync(testDir)) {
      fs.rmSync(testDir, { recursive: true, force: true })
    }
    vi.clearAllMocks()
  })

  describe('validateDiffSpec', () => {
    it('정상적인 GameUpdateDiffSpec은 검증을 통과한다', () => {
      expect(() => validateDiffSpec(validSpec)).not.toThrow()
    })

    it('객체가 아니거나 null인 경우 에러를 던진다', () => {
      expect(() => validateDiffSpec(null)).toThrow('객체 형식이 아닙니다')
      expect(() => validateDiffSpec('문자열')).toThrow('객체 형식이 아닙니다')
    })

    it('noticeId가 유효하지 않으면 에러를 던진다', () => {
      expect(() => validateDiffSpec({ ...validSpec, noticeId: 0 })).toThrow(
        'noticeId는 양의 정수여야 합니다'
      )
      expect(() => validateDiffSpec({ ...validSpec, noticeId: -5 })).toThrow(
        'noticeId는 양의 정수여야 합니다'
      )
    })

    it('카테고리가 올바르지 않으면 에러를 던진다', () => {
      expect(() =>
        validateDiffSpec({
          ...validSpec,
          matchedCategories: ['unknown_cat' as unknown as 'boss_price']
        })
      ).toThrow('알 수 없는 카테고리입니다')
    })

    it('changes 내부 항목의 필수 값이 누락되면 에러를 던진다', () => {
      expect(() =>
        validateDiffSpec({
          ...validSpec,
          changes: [
            {
              category: 'boss_price',
              action: 'update',
              target: { name: '' }, // 비어있는 이름
              newValue: 1000
            }
          ]
        })
      ).toThrow('필수 필드')
    })
  })

  describe('getDefaultExportDirectory', () => {
    it('기본 디렉터리 경로를 정상 반환한다', () => {
      const dir = getDefaultExportDirectory()
      expect(dir).toBeDefined()
      expect(typeof dir).toBe('string')
    })
  })

  describe('saveDiffSpecToFile & loadDiffSpecFromFile', () => {
    it('DiffSpec을 지정된 경로에 JSON 파일로 저장하고 다시 불러온다', async () => {
      const filePath = path.join(testDir, 'custom-diff.json')
      const result = await saveDiffSpecToFile(validSpec, { filePath })

      expect(result.filePath).toBe(filePath)
      expect(result.byteCount).toBeGreaterThan(0)
      expect(fs.existsSync(filePath)).toBe(true)

      const loaded = await loadDiffSpecFromFile(filePath)
      expect(loaded).toEqual(validSpec)
    })

    it('directory 옵션만 전달 시 noticeId 기반 파일명으로 자동 생성한다', async () => {
      const result = await saveDiffSpecToFile(validSpec, { directory: testDir })

      expect(result.filePath).toBe(
        path.join(testDir, `game-update-diff-${validSpec.noticeId}.json`)
      )
      expect(fs.existsSync(result.filePath)).toBe(true)
    })

    it('존재하지 않는 파일을 로드하면 에러를 발생시킨다', async () => {
      await expect(loadDiffSpecFromFile(path.join(testDir, 'non-existent.json'))).rejects.toThrow(
        '파일을 찾을 수 없습니다'
      )
    })
  })

  describe('saveDiffSpecsBatch', () => {
    it('여러 개의 DiffSpec을 일괄 저장하고 combine 옵션 적용 시 합본 파일을 생성한다', async () => {
      const spec2: GameUpdateDiffSpec = {
        ...validSpec,
        noticeId: 18275,
        noticeTitle: '두 번째 공지'
      }

      const result = await saveDiffSpecsBatch([validSpec, spec2], {
        directory: testDir,
        combine: true,
        combinedFileName: 'all-diffs.json'
      })

      expect(result.filePaths).toHaveLength(2)
      expect(result.combinedFilePath).toBe(path.join(testDir, 'all-diffs.json'))
      expect(fs.existsSync(result.combinedFilePath!)).toBe(true)

      const combinedContent = JSON.parse(fs.readFileSync(result.combinedFilePath!, 'utf-8'))
      expect(combinedContent.totalSpecs).toBe(2)
      expect(combinedContent.specs).toHaveLength(2)
    })
  })

  describe('exportDiffSpecWithDialog', () => {
    it('사용자가 대화상자에서 취소하면 { canceled: true }를 반환한다', async () => {
      vi.mocked(dialog.showSaveDialog).mockResolvedValueOnce({
        canceled: true,
        filePath: ''
      })

      const result = await exportDiffSpecWithDialog(validSpec)
      expect(result.canceled).toBe(true)
      expect(result.filePath).toBeUndefined()
    })

    it('사용자가 경로를 선택하면 해당 경로로 파일을 저장하고 성공 결과를 반환한다', async () => {
      const selectedPath = path.join(testDir, 'dialog-saved.json')
      vi.mocked(dialog.showSaveDialog).mockResolvedValueOnce({
        canceled: false,
        filePath: selectedPath
      })

      const result = await exportDiffSpecWithDialog(validSpec)
      expect(result.canceled).toBe(false)
      expect(result.filePath).toBe(selectedPath)
      expect(fs.existsSync(selectedPath)).toBe(true)

      const loaded = await loadDiffSpecFromFile(selectedPath)
      expect(loaded.noticeId).toBe(validSpec.noticeId)
    })
  })
})
