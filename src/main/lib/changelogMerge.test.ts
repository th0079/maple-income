import { describe, expect, it } from 'vitest'
import { listChangelogVersions, mergeNewerReleases } from './changelogMerge'

const LOCAL = `# Changelog

메이플스토리 보스 메소 수익 계산기 변경 이력입니다.

---

## [Unreleased]

## [2.50.0] - 2026-10-06

### 신규 기능 및 개선

- 가계부 메모 수정

## [2.49.0] - 2026-10-05

- 글꼴 변경
`

describe('listChangelogVersions', () => {
  it('Unreleased를 빼고 버전 헤더만 순서대로 돌려준다', () => {
    expect(listChangelogVersions(LOCAL)).toEqual(['2.50.0', '2.49.0'])
  })
})

describe('mergeNewerReleases', () => {
  it('설치된 버전 이후 릴리스를 최신순으로 Unreleased 바로 아래에 끼워 넣는다 (UTC 날짜는 KST로)', () => {
    const merged = mergeNewerReleases(
      LOCAL,
      [
        { version: 'v2.51.0', date: '2026-10-06T18:04:10Z', notes: '### 신규 기능\n\n- 출석' },
        { version: '2.52.0', date: '2026-10-08', notes: '- 펫 추가' }
      ],
      '2.50.0'
    )
    expect(listChangelogVersions(merged)).toEqual(['2.52.0', '2.51.0', '2.50.0', '2.49.0'])
    expect(merged).toContain('## [2.52.0] - 2026-10-08\n\n- 펫 추가\n')
    expect(merged).toContain('## [2.51.0] - 2026-10-07\n\n### 신규 기능\n\n- 출석\n')
    expect(merged.indexOf('## [Unreleased]')).toBeLessThan(merged.indexOf('## [2.52.0]'))
  })

  it('이미 CHANGELOG에 있거나 설치된 버전 이하이거나 본문이 비면 넣지 않는다', () => {
    const merged = mergeNewerReleases(
      LOCAL,
      [
        { version: '2.50.0', notes: '- 중복' },
        { version: '2.48.0', notes: '- 이전 버전' },
        { version: '2.51.0', notes: '   ' },
        { version: 'nightly', notes: '- 잘못된 태그' }
      ],
      '2.50.0'
    )
    expect(merged).toBe(LOCAL)
  })

  it('같은 버전이 두 번 오면(GitHub + 업데이트 정보) 먼저 온 것만 넣는다', () => {
    const merged = mergeNewerReleases(
      LOCAL,
      [
        { version: '2.51.0', notes: '- GitHub 노트' },
        { version: '2.51.0', notes: '- 업데이트 정보 노트' }
      ],
      '2.50.0'
    )
    expect(merged).toContain('- GitHub 노트')
    expect(merged).not.toContain('- 업데이트 정보 노트')
  })

  it('Unreleased가 없으면 첫 버전 헤더 앞에 넣는다', () => {
    const local = '# Changelog\n\n## [1.0.0]\n\n- 처음\n'
    const merged = mergeNewerReleases(local, [{ version: '1.1.0', notes: '- 다음' }], '1.0.0')
    expect(merged).toBe('# Changelog\n\n## [1.1.0]\n\n- 다음\n\n## [1.0.0]\n\n- 처음\n')
  })
})
