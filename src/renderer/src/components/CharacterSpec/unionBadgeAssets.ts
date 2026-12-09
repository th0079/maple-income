const badgeImageMap = {
  'novice-1': new URL('../../assets/유니온/novice-1.webp', import.meta.url).href,
  'novice-2': new URL('../../assets/유니온/novice-2.webp', import.meta.url).href,
  'novice-3': new URL('../../assets/유니온/novice-3.webp', import.meta.url).href,
  'novice-4': new URL('../../assets/유니온/novice-4.webp', import.meta.url).href,
  'novice-5': new URL('../../assets/유니온/novice-5.webp', import.meta.url).href,
  'veteran-1': new URL('../../assets/유니온/veteran-1.webp', import.meta.url).href,
  'veteran-2': new URL('../../assets/유니온/veteran-2.webp', import.meta.url).href,
  'veteran-3': new URL('../../assets/유니온/veteran-3.webp', import.meta.url).href,
  'veteran-4': new URL('../../assets/유니온/veteran-4.webp', import.meta.url).href,
  'veteran-5': new URL('../../assets/유니온/veteran-5.webp', import.meta.url).href,
  'master-1': new URL('../../assets/유니온/master-1.webp', import.meta.url).href,
  'master-2': new URL('../../assets/유니온/master-2.webp', import.meta.url).href,
  'master-3': new URL('../../assets/유니온/master-3.webp', import.meta.url).href,
  'master-4': new URL('../../assets/유니온/master-4.webp', import.meta.url).href,
  'master-5': new URL('../../assets/유니온/master-5.webp', import.meta.url).href,
  'grandmaster-1': new URL('../../assets/유니온/grandmaster-1.webp', import.meta.url).href,
  'grandmaster-2': new URL('../../assets/유니온/grandmaster-2.webp', import.meta.url).href,
  'grandmaster-3': new URL('../../assets/유니온/grandmaster-3.webp', import.meta.url).href,
  'grandmaster-4': new URL('../../assets/유니온/grandmaster-4.webp', import.meta.url).href,
  'grandmaster-5': new URL('../../assets/유니온/grandmaster-5.webp', import.meta.url).href,
  'supreme-1': new URL('../../assets/유니온/supreme-1.webp', import.meta.url).href,
  'supreme-2': new URL('../../assets/유니온/supreme-2.webp', import.meta.url).href,
  'supreme-3': new URL('../../assets/유니온/supreme-3.webp', import.meta.url).href,
  'supreme-4': new URL('../../assets/유니온/supreme-4.webp', import.meta.url).href,
  'supreme-5': new URL('../../assets/유니온/supreme-5.webp', import.meta.url).href
} as const

const unionGradePrefixes = [
  { tier: 'supreme', names: ['슈프림 유니온', 'supreme union', 'supreme'] },
  {
    tier: 'grandmaster',
    names: ['그랜드 마스터 유니온', 'grand master union', 'grandmaster union', 'grandmaster']
  },
  { tier: 'master', names: ['마스터 유니온', 'master union', 'master'] },
  { tier: 'veteran', names: ['베테랑 유니온', 'veteran union', 'veteran'] },
  { tier: 'novice', names: ['노비스 유니온', 'novice union', 'novice'] }
] as const

type BadgeKey = keyof typeof badgeImageMap

export interface UnionBadgeAsset {
  src: string
  tier: string
  stage: number
}

export function resolveUnionBadgeAsset(grade: string): UnionBadgeAsset | null {
  const normalized = grade.trim().toLowerCase()
  const stageMatch = normalized.match(/([1-5])\s*$/)
  const stage = stageMatch ? Number(stageMatch[1]) : 1

  const matchedTier = unionGradePrefixes.find((entry) =>
    entry.names.some((name) => normalized.includes(name))
  )

  if (!matchedTier) {
    return null
  }

  const key = `${matchedTier.tier}-${stage}` as BadgeKey

  return {
    src: badgeImageMap[key],
    tier: matchedTier.tier,
    stage
  }
}
