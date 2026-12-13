import type { UnionArtifactResponse } from '@shared/types'

/** 종합 능력치의 이름 */
export const COOLDOWN_SKIP_STAT = '재사용 대기시간 미적용'

/** 아티팩트 효과 이름: '재사용 대기시간 미적용 확률 7.50% 증가' (레벨당 0.75%) */
const ARTIFACT_EFFECT = /^재사용 대기시간 미적용 확률 (\d+(?:\.\d+)?)%/

/**
 * 넥슨 종합 능력치는 재사용 대기시간 미적용을 소수점을 버리고 준다(7.5% → '7').
 * 소수점이 생기는 곳은 유니온 아티팩트뿐이라, 그 효과의 소수 부분을 되돌려 '7.50'으로 만든다.
 * 아티팩트보다 작은 값(조회 시점이 다른 경우)이나 이미 소수점이 있는 값은 그대로 둔다
 */
export function restoreCooldownSkipDecimal(
  value: string,
  artifact: UnionArtifactResponse | null | undefined
): string {
  const trimmed = String(value).trim()
  if (!/^\d+$/.test(trimmed)) return value
  const effects = Array.isArray(artifact?.union_artifact_effect)
    ? artifact.union_artifact_effect
    : []
  for (const effect of effects) {
    const percent = Number(ARTIFACT_EFFECT.exec(String(effect?.name ?? '').trim())?.[1] ?? NaN)
    if (Number.isNaN(percent) || Number.isInteger(percent)) continue
    const whole = Math.floor(percent)
    if (Number(trimmed) < whole) return value
    return (Number(trimmed) + (percent - whole)).toFixed(2)
  }
  return value
}
