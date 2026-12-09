import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import * as fs from 'fs'
import * as path from 'path'
import type { GameUpdateDiffSpec } from '@shared/types'
import {
  applyBossPricePatch,
  applyDiffSpec,
  applyDiffSpecFile,
  backupBossData,
  getDefaultBackupDir,
  getDefaultBossDataPath,
  rollbackPatch
} from './patchApplier'

describe('PatchApplier (자동 패치 적용기)', () => {
  const testDir = path.resolve(process.cwd(), 'scratch', 'test-patch-applier')
  const mockBossDataPath = path.join(testDir, 'mock_boss_data.json')
  const mockBackupDir = path.join(testDir, 'backups')

  const initialMockBossData = {
    boss_data: {
      daily: [
        { name: '자쿰', difficulty: '이지', price: 114000, multiplier: 1.0 },
        { name: '자쿰', difficulty: '노멀', price: 349000, multiplier: 3.06 }
      ],
      weekly: [
        { name: '스우', difficulty: '노멀', price: 8350000, multiplier: 1.0 },
        { name: '데미안', difficulty: '노멀', price: 8750000, multiplier: 1.0 }
      ],
      monthly: [
        { name: '검은 마법사', difficulty: '하드', price: 465000000 },
        { name: '검은 마법사', difficulty: '익스트림', price: 5680000000 }
      ]
    }
  }

  beforeEach(() => {
    if (!fs.existsSync(testDir)) {
      fs.mkdirSync(testDir, { recursive: true })
    }
    fs.writeFileSync(mockBossDataPath, JSON.stringify(initialMockBossData, null, 2), 'utf-8')
  })

  afterEach(() => {
    if (fs.existsSync(testDir)) {
      fs.rmSync(testDir, { recursive: true, force: true })
    }
  })

  describe('getDefaultBossDataPath & getDefaultBackupDir', () => {
    it('기본 경로들을 문자열로 정상 반환한다', () => {
      expect(typeof getDefaultBossDataPath()).toBe('string')
      expect(typeof getDefaultBackupDir()).toBe('string')
    })
  })

  describe('applyBossPricePatch (순수 로직 검증)', () => {
    it('기존 보스의 가격을 정상 갱신한다 (action: update)', () => {
      const changes = [
        {
          category: 'boss_price' as const,
          action: 'update' as const,
          target: { name: '스우', difficulty: '노멀' },
          currentValue: 8350000,
          newValue: 9000000
        }
      ]

      const { updatedBossData, details } = applyBossPricePatch(initialMockBossData, changes)

      const suwoo = updatedBossData.boss_data.weekly?.find((b) => b.name === '스우')
      expect(suwoo?.price).toBe(9000000)
      expect(details[0].status).toBe('applied')
      expect(details[0].newValue).toBe(9000000)
      expect(details[0].oldValue).toBe(8350000)
    })

    it('신규 보스를 주간 보스에 등록한다 (action: add)', () => {
      const changes = [
        {
          category: 'boss_price' as const,
          action: 'add' as const,
          target: { name: '신규보스', difficulty: '하드' },
          newValue: 100000000
        }
      ]

      const { updatedBossData, details } = applyBossPricePatch(initialMockBossData, changes)

      const newBoss = updatedBossData.boss_data.weekly?.find((b) => b.name === '신규보스')
      expect(newBoss).toBeDefined()
      expect(newBoss?.price).toBe(100000000)
      expect(details[0].status).toBe('applied')
    })

    it('기존 보스를 제거한다 (action: remove)', () => {
      const changes = [
        {
          category: 'boss_price' as const,
          action: 'remove' as const,
          target: { name: '데미안', difficulty: '노멀' },
          newValue: 0
        }
      ]

      const { updatedBossData, details } = applyBossPricePatch(initialMockBossData, changes)

      const demian = updatedBossData.boss_data.weekly?.find((b) => b.name === '데미안')
      expect(demian).toBeUndefined()
      expect(details[0].status).toBe('applied')
    })

    it('존재하지 않는 보스 update 시 failed 처리된다', () => {
      const changes = [
        {
          category: 'boss_price' as const,
          action: 'update' as const,
          target: { name: '없는보스', difficulty: '노멀' },
          newValue: 50000000
        }
      ]

      const { details } = applyBossPricePatch(initialMockBossData, changes)
      expect(details[0].status).toBe('failed')
      expect(details[0].message).toContain('일치하는 보스/난이도를 찾지 못했습니다')
    })

    it('boss_price 외의 카테고리는 skipped 처리된다', () => {
      const changes = [
        {
          category: 'symbol_spec' as const,
          action: 'update' as const,
          target: { name: '어센틱심볼' },
          newValue: '스펙변경'
        }
      ]

      const { details } = applyBossPricePatch(initialMockBossData, changes)
      expect(details[0].status).toBe('skipped')
      expect(details[0].message).toContain('수동 검토 필요')
    })
  })

  describe('applyDiffSpec (파일 적용 및 dry-run)', () => {
    const sampleSpec: GameUpdateDiffSpec = {
      noticeId: 1001,
      noticeTitle: '[패치] 결정석 변경',
      noticeDate: '2026-10-01',
      noticeUrl: 'https://example.com/1001',
      generatedAt: '2026-10-01T00:00:00Z',
      matchedCategories: ['boss_price'],
      changes: [
        {
          category: 'boss_price',
          action: 'update',
          target: { name: '스우', difficulty: '노멀' },
          newValue: 9500000
        }
      ],
      summary: '스우 가격 변경'
    }

    it('dryRun 옵션 시 실제 파일을 수정하지 않고 시뮬레이션 결과만 반환한다', async () => {
      const result = await applyDiffSpec(sampleSpec, {
        bossDataPath: mockBossDataPath,
        dryRun: true
      })

      expect(result.appliedCount).toBe(1)
      expect(result.message).toContain('Dry-Run')
      expect(result.backupPath).toBeUndefined()

      // 원본 파일은 그대로 8350000이어야 함
      const fileContent = JSON.parse(fs.readFileSync(mockBossDataPath, 'utf-8'))
      expect(fileContent.boss_data.weekly[0].price).toBe(8350000)
    })

    it('실제 패치 적용 시 백업을 생성하고 파일에 새로운 가격을 쓴다', async () => {
      const result = await applyDiffSpec(sampleSpec, {
        bossDataPath: mockBossDataPath,
        backupDir: mockBackupDir,
        dryRun: false
      })

      expect(result.success).toBe(true)
      expect(result.appliedCount).toBe(1)
      expect(result.backupPath).toBeDefined()
      expect(fs.existsSync(result.backupPath!)).toBe(true)

      // 백업 파일에는 기존 가격(8350000)이 보존되어야 함
      const backupContent = JSON.parse(fs.readFileSync(result.backupPath!, 'utf-8'))
      expect(backupContent.boss_data.weekly[0].price).toBe(8350000)

      // 대상 파일은 새로운 가격(9500000)으로 갱신되어야 함
      const updatedContent = JSON.parse(fs.readFileSync(mockBossDataPath, 'utf-8'))
      expect(updatedContent.boss_data.weekly[0].price).toBe(9500000)
    })
  })

  describe('rollbackPatch & backupBossData', () => {
    it('백업을 생성하고, 파일이 변경된 후 롤백을 수행하면 원래 상태로 복원된다', async () => {
      const backupPath = await backupBossData(mockBossDataPath, 9999, mockBackupDir)
      expect(fs.existsSync(backupPath)).toBe(true)

      // 파일 수정
      const modified = { ...initialMockBossData, modified: true }
      fs.writeFileSync(mockBossDataPath, JSON.stringify(modified), 'utf-8')

      // 롤백 실행
      const rollbackResult = await rollbackPatch(backupPath, mockBossDataPath)
      expect(rollbackResult.success).toBe(true)

      const restored = JSON.parse(fs.readFileSync(mockBossDataPath, 'utf-8'))
      expect(restored.boss_data.weekly[0].price).toBe(8350000)
      expect(restored.modified).toBeUndefined()
    })

    it('존재하지 않는 백업 파일 롤백 시도시 에러를 던진다', async () => {
      await expect(
        rollbackPatch(path.join(testDir, 'no_such_backup.json'), mockBossDataPath)
      ).rejects.toThrow('백업 파일을 찾을 수 없습니다')
    })
  })

  describe('applyDiffSpecFile', () => {
    it('저장된 diff spec JSON 파일 경로를 통해 직접 패치를 적용한다', async () => {
      const diffSpecFile = path.join(testDir, 'game-update-diff-2001.json')
      const spec: GameUpdateDiffSpec = {
        noticeId: 2001,
        noticeTitle: '파일 테스트 공지',
        noticeDate: '2026-10-01',
        noticeUrl: 'https://example.com/2001',
        generatedAt: '2026-10-01T00:00:00Z',
        matchedCategories: ['boss_price'],
        changes: [
          {
            category: 'boss_price',
            action: 'update',
            target: { name: '자쿰', difficulty: '이지' },
            newValue: 150000
          }
        ],
        summary: '자쿰 가격 변경'
      }
      fs.writeFileSync(diffSpecFile, JSON.stringify(spec, null, 2), 'utf-8')

      const result = await applyDiffSpecFile(diffSpecFile, {
        bossDataPath: mockBossDataPath,
        backupDir: mockBackupDir
      })

      expect(result.success).toBe(true)
      expect(result.appliedCount).toBe(1)

      const updated = JSON.parse(fs.readFileSync(mockBossDataPath, 'utf-8'))
      expect(updated.boss_data.daily[0].price).toBe(150000)
    })
  })
})
