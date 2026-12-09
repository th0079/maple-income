function normalizeText(value: string | null | undefined): string {
  return (value ?? '').replace(/\s+/g, '').toLowerCase()
}

export type CoreMappingStatus = 'released' | 'planned'
export type FutureCoreType = 'skill' | 'common'

export type CoreMappingEntry = {
  coreName: string
  skillNames: string[]
  status?: CoreMappingStatus
}

export type FutureCoreSlot = {
  slotId: string
  type: FutureCoreType
  notes: string
}

export type CharacterCoreMappingConfig = {
  released: CoreMappingEntry[]
  upcoming: FutureCoreSlot[]
}

function buildDefaultMappedSkillNames(coreName: string | null | undefined): string[] {
  const base = (coreName ?? '').trim()
  if (!base) return []

  const candidates = new Set<string>()
  const queue = [base]

  while (queue.length > 0) {
    const current = queue.shift()?.trim() ?? ''
    if (!current || candidates.has(current)) continue
    candidates.add(current)

    const viNormalized = current
      .replace(/\s*VI$/i, '')
      .replace(/^VI\s*[-:]\s*/i, '')
      .trim()
    if (viNormalized && !candidates.has(viNormalized)) {
      queue.push(viNormalized)
    }

    const withoutParen = current
      .replace(/\([^)]*\)/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
    if (withoutParen && !candidates.has(withoutParen)) {
      queue.push(withoutParen)
    }

    const parenMatches = Array.from(current.matchAll(/\(([^)]*)\)/g), (match) => match[1] ?? '')
    for (const match of parenMatches) {
      if (match.trim()) queue.push(match)
    }

    const splitParts = current
      .split(/[/,&+\u00b7]|(?:\s+-\s+)|(?:\s{2,})/)
      .map((part) => part.trim())
      .filter(Boolean)

    if (splitParts.length > 1) {
      for (const part of splitParts) {
        queue.push(part)
      }
    }
  }

  return Array.from(candidates)
}

export function getMappedSkillNames(
  characterClass: string | null | undefined,
  coreName: string | null | undefined
): string[] {
  // 직업과 상관없이 같은 규칙으로 찾는다 (직업별로 나눠 둔 분기가 같은 결과를 냈다)
  void characterClass
  if (!normalizeText(coreName)) return []
  return buildDefaultMappedSkillNames(coreName)
}
