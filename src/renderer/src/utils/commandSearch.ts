/** 통합 검색(Ctrl+K, Common/CommandBar)의 검색 규칙 — 이름·검색어 일치와 한글 초성(ㄱㄱㅂ → 가계부) */

export type CommandGroup = '화면' | '캐릭터' | '설정' | '동작'

/** 결과 목록에서 묶음이 놓이는 기본 순서 (검색어가 있으면 가장 잘 맞는 항목이 있는 묶음부터) */
export const COMMAND_GROUP_ORDER: readonly CommandGroup[] = ['화면', '캐릭터', '설정', '동작']

export interface CommandEntry {
  id: string
  group: CommandGroup
  /** 목록에 보이는 이름 */
  label: string
  /** 이름 오른쪽에 흐리게 (예: 캐릭터의 이동할 화면) */
  hint?: string
  /** 이름 외에 찾을 말 (예: 화면 설정 → 테마·글꼴) */
  keywords?: readonly string[]
  /** 검색어를 넣어야 보인다 (캐릭터처럼 많은 항목) */
  searchOnly?: boolean
}

const CHOSUNG = [
  'ㄱ',
  'ㄲ',
  'ㄴ',
  'ㄷ',
  'ㄸ',
  'ㄹ',
  'ㅁ',
  'ㅂ',
  'ㅃ',
  'ㅅ',
  'ㅆ',
  'ㅇ',
  'ㅈ',
  'ㅉ',
  'ㅊ',
  'ㅋ',
  'ㅌ',
  'ㅍ',
  'ㅎ'
]
const HANGUL_START = 0xac00
const HANGUL_END = 0xd7a3

/** 한글 음절은 초성으로, 나머지 글자는 그대로 (가계부 → ㄱㄱㅂ) */
export function toChosung(text: string): string {
  let result = ''
  for (const char of text) {
    const code = char.charCodeAt(0)
    result +=
      code >= HANGUL_START && code <= HANGUL_END
        ? CHOSUNG[Math.floor((code - HANGUL_START) / 588)]
        : char
  }
  return result
}

/** 비교용: 소문자, 띄어쓰기 없앰 */
function normalize(text: string): string {
  return text.toLowerCase().replace(/\s+/g, '')
}

const CHOSUNG_ONLY = /^[ㄱ-ㅎ]+$/

/** 맞는 정도 (클수록 앞), 맞지 않으면 0 */
export function commandScore(entry: CommandEntry, query: string): number {
  const q = normalize(query)
  if (!q) return 1
  const label = normalize(entry.label)
  if (label === q) return 100
  if (label.startsWith(q)) return 80
  if (label.includes(q)) return 60
  const keywords = (entry.keywords ?? []).map(normalize)
  if (keywords.some((keyword) => keyword.startsWith(q))) return 50
  if (keywords.some((keyword) => keyword.includes(q))) return 40
  if (CHOSUNG_ONLY.test(q)) {
    const chosung = toChosung(label)
    if (chosung.startsWith(q)) return 30
    if (chosung.includes(q)) return 20
    if (keywords.some((keyword) => toChosung(keyword).includes(q))) return 10
  }
  return 0
}

/**
 * 검색 결과. 검색어가 없으면 searchOnly가 아닌 항목을 묶음 순서대로, 있으면 맞는 항목을 잘 맞는 순서로 두되
 * 같은 묶음끼리 모은다(묶음은 그 묶음에서 가장 잘 맞는 항목 순, 같은 점수면 넣은 순서)
 */
export function searchCommands<T extends CommandEntry>(entries: readonly T[], query: string): T[] {
  const hasQuery = normalize(query).length > 0
  const scored = entries
    .map((entry, index) => ({ entry, index, score: commandScore(entry, query) }))
    .filter(({ entry, score }) => score > 0 && (hasQuery || !entry.searchOnly))
  if (!hasQuery) {
    return scored
      .sort(
        (a, b) =>
          COMMAND_GROUP_ORDER.indexOf(a.entry.group) - COMMAND_GROUP_ORDER.indexOf(b.entry.group) ||
          a.index - b.index
      )
      .map(({ entry }) => entry)
  }
  scored.sort((a, b) => b.score - a.score || a.index - b.index)
  const groups = new Map<CommandGroup, T[]>()
  for (const { entry } of scored) {
    const list = groups.get(entry.group)
    if (list) list.push(entry)
    else groups.set(entry.group, [entry])
  }
  return [...groups.values()].flat()
}
