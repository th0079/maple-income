import { describe, expect, it } from 'vitest'
import { commandScore, searchCommands, toChosung, type CommandEntry } from './commandSearch'

const entries: CommandEntry[] = [
  { id: 'page:dashboard', group: '화면', label: '대시보드' },
  { id: 'page:ledger', group: '화면', label: '가계부' },
  { id: 'page:spec', group: '화면', label: '캐릭터 스펙' },
  { id: 'char:1:spec', group: '캐릭터', label: '가나다', hint: '캐릭터 스펙', searchOnly: true },
  { id: 'settings:display', group: '설정', label: '화면', keywords: ['테마', '글꼴'] },
  { id: 'action:theme', group: '동작', label: '테마 바꾸기' }
]
const ids = (list: CommandEntry[]): string[] => list.map((entry) => entry.id)

describe('toChosung', () => {
  it('한글 음절만 초성으로 바꾼다', () => {
    expect(toChosung('가계부')).toBe('ㄱㄱㅂ')
    expect(toChosung('까치 A1')).toBe('ㄲㅊ A1')
  })
})

describe('commandScore', () => {
  it('정확히 > 앞부분 > 포함 > 검색어 > 초성 순으로 점수를 준다', () => {
    const ledger = entries[1]
    expect(commandScore(ledger, '가계부')).toBeGreaterThan(commandScore(ledger, '가계'))
    expect(commandScore(ledger, '가계')).toBeGreaterThan(commandScore(ledger, '계부'))
    expect(commandScore(entries[4], '테마')).toBeGreaterThan(commandScore(ledger, 'ㄱㄱㅂ'))
    expect(commandScore(ledger, 'ㄱㄱㅂ')).toBeGreaterThan(0)
    expect(commandScore(ledger, '보스')).toBe(0)
  })

  it('띄어쓰기·대소문자를 무시한다', () => {
    expect(commandScore(entries[2], '캐릭터스펙')).toBe(100)
    expect(commandScore({ id: 'x', group: '화면', label: 'API 키' }, 'api')).toBe(80)
  })
})

describe('searchCommands', () => {
  it('검색어가 없으면 searchOnly를 빼고 묶음 순서대로', () => {
    expect(ids(searchCommands(entries, ' '))).toEqual([
      'page:dashboard',
      'page:ledger',
      'page:spec',
      'settings:display',
      'action:theme'
    ])
  })

  it('검색어가 있으면 가장 잘 맞는 묶음부터, 묶음 안은 잘 맞는 순', () => {
    // '테마': 동작 '테마 바꾸기'(이름 앞부분 80) > 설정 '화면'(검색어 50)
    expect(ids(searchCommands(entries, '테마'))).toEqual(['action:theme', 'settings:display'])
    // '가': 캐릭터 '가나다'와 화면 '가계부'는 같은 점수 — 넣은 순서(화면 먼저)
    expect(ids(searchCommands(entries, '가'))).toEqual(['page:ledger', 'char:1:spec'])
  })

  it('캐릭터는 검색어로 찾을 수 있다, 맞는 게 없으면 빈 목록', () => {
    expect(ids(searchCommands(entries, '가나'))).toEqual(['char:1:spec'])
    expect(searchCommands(entries, '없는말')).toEqual([])
  })
})
