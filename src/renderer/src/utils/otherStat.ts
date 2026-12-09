import type { OtherStatResponse } from '@shared/types'

export interface OtherStatGroup {
  /** 응답의 other_stat_type 그대로 (예: '[마스터라벨 플러스] 전투 플러스') */
  title: string
  stats: { name: string; value: string }[]
}

/** 0이나 빈 값은 효과가 없는 것이라 뺀다 (숫자가 아닌 값은 그대로 둔다) */
function hasEffect(value: string): boolean {
  const trimmed = value.trim()
  if (!trimmed) return false
  const n = Number(trimmed.replace(/,/g, '').replace(/%$/, ''))
  return Number.isNaN(n) || n !== 0
}

/**
 * 기타 능력치 영향 요소 응답 → 화면에 그릴 묶음. 처음 보는 종류도 버리지 않고 이름 그대로 보여 주며,
 * 효과가 하나도 없는 묶음은 뺀다
 */
export function toOtherStatGroups(
  response: OtherStatResponse | null | undefined
): OtherStatGroup[] {
  if (!response || !Array.isArray(response.other_stat)) return []
  return response.other_stat.flatMap((entry) => {
    const title = typeof entry?.other_stat_type === 'string' ? entry.other_stat_type.trim() : ''
    if (!title || !Array.isArray(entry.stat_info)) return []
    const stats = entry.stat_info
      .filter(
        (stat) =>
          typeof stat?.stat_name === 'string' &&
          stat.stat_name.trim() !== '' &&
          stat.stat_value != null &&
          hasEffect(String(stat.stat_value))
      )
      .map((stat) => ({ name: stat.stat_name.trim(), value: String(stat.stat_value).trim() }))
    return stats.length > 0 ? [{ title, stats }] : []
  })
}
