import { matchItemSearch } from '../../../utils/koreanSearch'

/** 고를 항목이 이보다 많으면 목록 위에 검색칸을 둔다 */
const SEARCH_THRESHOLD = 10

export interface HistoryFilterOption {
  value: string
  label: string
  /** 이름 왼쪽 24px 칸에 들어갈 이미지 */
  image: React.ReactNode
  /** 이름 바로 앞에 붙는 작은 아이콘 (캐릭터의 월드) */
  mark?: React.ReactNode
  /** 펼친 목록의 오른쪽에 덧붙일 정보 (캐릭터의 월드 이름) */
  detail?: React.ReactNode
}

/** 첫 항목('모든 …')을 뺀 개수로 정한다 */
export function isFilterSearchable(options: readonly HistoryFilterOption[]): boolean {
  return options.length - 1 > SEARCH_THRESHOLD
}

/** 검색어가 있으면 '모든 …'을 빼고 이름이 맞는 항목만 */
export function searchFilterOptions(
  options: readonly HistoryFilterOption[],
  query: string
): readonly HistoryFilterOption[] {
  const trimmed = query.trim()
  if (!trimmed) return options
  return options.slice(1).filter((option) => matchItemSearch(option.label, trimmed))
}

/** 고른 값이 아직 목록에 없으면(불러오는 중) '모든 …'으로 보이지 않게 고른 이름을 그대로 보여 준다 */
export function resolveSelectedOption(
  options: readonly HistoryFilterOption[],
  value: string
): HistoryFilterOption {
  return (
    options.find((option) => option.value === value) ?? {
      value,
      label: value,
      image: options[0]?.image
    }
  )
}

/** 방향키로 옮길 자리 (끝에서 처음으로 돈다). 가리킨 항목이 없거나(-1) 목록이 줄었으면 끝에서 시작한다 */
export function moveActiveIndex(current: number, step: 1 | -1, count: number): number {
  if (count === 0) return -1
  if (current < 0 || current >= count) return step === 1 ? 0 : count - 1
  return (current + step + count) % count
}
