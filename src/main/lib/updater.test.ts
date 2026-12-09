import { describe, it, expect, vi } from 'vitest'

vi.mock('electron', () => ({
  BrowserWindow: vi.fn(),
  app: { getAppPath: vi.fn(() => '') }
}))
vi.mock('@electron-toolkit/utils', () => ({
  is: { dev: false }
}))
vi.mock('electron-updater', () => ({
  autoUpdater: {
    logger: null,
    on: vi.fn()
  }
}))
vi.mock('./logger', () => ({
  default: { error: vi.fn(), warn: vi.fn(), info: vi.fn() }
}))

import {
  extractNotesFromUpdateInfo,
  extractVersionChangelog,
  resolveThemeColors,
  extractTocItems
} from './updater'

describe('extractNotesFromUpdateInfo', () => {
  it('문자열 형태의 releaseNotes가 있으면 정상 반환한다', () => {
    const info = {
      version: '2.44.0',
      releaseNotes: '### 신규 기능\n- 새 기능 설명'
    }
    expect(extractNotesFromUpdateInfo(info, '2.44.0')).toBe('### 신규 기능\n- 새 기능 설명')
  })

  it('배열 형태의 releaseNotes에서 일치하는 버전을 찾아 반환한다', () => {
    const info = {
      version: '2.44.0',
      releaseNotes: [
        { version: '2.43.0', note: '구버전 노트' },
        { version: '2.44.0', note: '신규 버전 노트' }
      ]
    }
    expect(extractNotesFromUpdateInfo(info, 'v2.44.0')).toBe('신규 버전 노트')
  })

  it('GitHub 릴리스 노트가 HTML이면 변경 내역 보기가 읽는 마크다운으로 바꿔 반환한다', () => {
    const info = {
      version: '2.47.0',
      releaseNotes: '<h3>신규 기능 및 개선</h3><ul><li><strong>계정</strong>: 설명</li></ul>'
    }
    expect(extractNotesFromUpdateInfo(info, '2.47.0')).toBe(
      '### 신규 기능 및 개선\n- **계정**: 설명'
    )
    expect(
      extractNotesFromUpdateInfo(
        {
          version: '2.47.0',
          releaseNotes: [{ version: '2.47.0', note: '<ul><li>항목</li></ul>' }]
        },
        '2.47.0'
      )
    ).toBe('- 항목')
  })

  it('releaseNotes가 없거나 비어있으면 null을 반환한다', () => {
    expect(extractNotesFromUpdateInfo(null, '2.44.0')).toBeNull()
    expect(
      extractNotesFromUpdateInfo({ version: '2.44.0', releaseNotes: '  ' }, '2.44.0')
    ).toBeNull()
    expect(extractNotesFromUpdateInfo({ version: '2.44.0', releaseNotes: [] }, '2.44.0')).toBeNull()
  })
})

describe('extractVersionChangelog', () => {
  const sampleChangelog = `
# Changelog

## [Unreleased]

## [2.44.0] - 2026-10-03

### 신규 기능 및 개선
- **캐릭터 정보 자동 갱신**: 앱 시작 시 캐릭터 정보 동기화

### 버그 수정
- **수익 계산 오류 수정**: 가계부 연동 버그 수정

## [2.43.0] - 2026-10-02

### 신규 기능
- 큐브 기록 지원
`

  it('특정 버전(2.44.0)의 섹션을 정확하게 추출한다', () => {
    const result = extractVersionChangelog(sampleChangelog, '2.44.0')
    expect(result).toContain('### 신규 기능 및 개선')
    expect(result).toContain('캐릭터 정보 자동 갱신')
    expect(result).toContain('### 버그 수정')
    expect(result).not.toContain('2.43.0')
    expect(result).not.toContain('큐브 기록 지원')
  })

  it('v 접두사가 붙은 버전(v2.44.0)도 정상 처리한다', () => {
    const result = extractVersionChangelog(sampleChangelog, 'v2.44.0')
    expect(result).toContain('### 신규 기능 및 개선')
    expect(result).toContain('### 버그 수정')
  })

  it('이전 버전(2.43.0) 섹션도 정상 추출한다', () => {
    const result = extractVersionChangelog(sampleChangelog, '2.43.0')
    expect(result).toContain('큐브 기록 지원')
    expect(result).not.toContain('2.44.0')
  })

  it('버전이 없거나 0.0.0-preview이면 가장 최신 버전 섹션을 반환한다', () => {
    const result = extractVersionChangelog(sampleChangelog, '0.0.0-preview')
    expect(result).toContain('캐릭터 정보 자동 갱신')
  })

  it('요청한 버전 구간이 없으면 다른 버전 구간을 돌려주지 않는다', () => {
    expect(extractVersionChangelog(sampleChangelog, '2.45.0')).toBeNull()
  })

  it('해당 버전이 없고 최신 매칭도 없으면 null을 반환한다', () => {
    const result = extractVersionChangelog('# Changelog\n\n내용 없음', '9.9.9')
    expect(result).toBeNull()
  })
})

describe('resolveThemeColors', () => {
  it('기본값 또는 dark 테마일 때 어두운 테마 팔레트를 반환한다', () => {
    const dark = resolveThemeColors({ theme: 'dark' })
    expect(dark.scheme).toBe('dark')
    expect(dark.canvas).toBe('#101828')
    expect(dark.surface).toBe('#1e2939')

    const defaultTheme = resolveThemeColors()
    expect(defaultTheme.scheme).toBe('dark')
    expect(defaultTheme.canvas).toBe('#101828')
  })

  it('light 테마일 때 밝은 테마 팔레트를 반환한다', () => {
    const light = resolveThemeColors({ theme: 'light' })
    expect(light.scheme).toBe('light')
    expect(light.canvas).toBe('#f9fafb')
    expect(light.surface).toBe('#ffffff')
    expect(light.text).toBe('#101828')
  })

  it('세이지(sage) 테마일 때 고유 팔레트를 반환한다', () => {
    const sage = resolveThemeColors({ theme: 'sage' })
    expect(sage.scheme).toBe('light')
    expect(sage.canvas).toBe('#f7f2eb')
    expect(sage.accent).toBe('#6c7e46')
  })

  it('코랄 민트(coral) 테마일 때 고유 팔레트를 반환한다', () => {
    const coral = resolveThemeColors({ theme: 'coral' })
    expect(coral.scheme).toBe('light')
    expect(coral.canvas).toBe('#e0ffff')
    expect(coral.accent).toBe('#ce5057')
  })

  it('미드나잇(midnight) 테마일 때 고유 팔레트를 반환한다', () => {
    const midnight = resolveThemeColors({ theme: 'midnight' })
    expect(midnight.scheme).toBe('dark')
    expect(midnight.canvas).toBe('#010736')
    expect(midnight.text).toBe('#fcf1d0')
  })

  it('린넨(linen) 테마일 때 고유 팔레트를 반환한다', () => {
    const linen = resolveThemeColors({ theme: 'linen' })
    expect(linen.scheme).toBe('light')
    expect(linen.canvas).toBe('#f3f1ee')
    expect(linen.accent).toBe('#8e7657')
  })

  it('커스텀(custom) 테마일 때 사용자 지정 팔레트 색상을 적용한다', () => {
    const custom = resolveThemeColors({
      theme: 'custom',
      customPalette: {
        background: '#202020',
        panel: '#303030',
        border: '#404040',
        accent: '#ff5500'
      }
    })
    expect(custom.scheme).toBe('dark')
    expect(custom.canvas).toBe('#202020')
    expect(custom.surface).toBe('#303030')
    expect(custom.border).toBe('#404040')
    expect(custom.accent).toBe('#ff5500')
  })
})

describe('extractTocItems', () => {
  it('CHANGELOG에서 버전 목록과 일자를 정상 추출한다', () => {
    const content = `
# Changelog

## [Unreleased]

## [2.44.0] - 2026-10-03
### 신규 기능

## [2.43.0] - 2026-10-02
### 버그 수정
`
    const items = extractTocItems(content)
    expect(items).toHaveLength(2)
    expect(items[0]).toEqual({
      id: 'v-2.44.0',
      label: 'v2.44.0',
      date: '2026-10-03'
    })
    expect(items[1]).toEqual({
      id: 'v-2.43.0',
      label: 'v2.43.0',
      date: '2026-10-02'
    })
  })

  it('버전 헤더가 없으면 빈 배열을 반환한다', () => {
    expect(extractTocItems('# Changelog\n\n내용 없음')).toEqual([])
  })
})
