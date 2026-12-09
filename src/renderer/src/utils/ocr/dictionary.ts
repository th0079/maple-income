import { BOSS_DROPS } from '../bossDropData'
import { getQuickRegisterItemNames } from '../../registries/drop'

/** Computes character-level Levenshtein edit distance between two strings. */
export function levenshteinDistance(a: string, b: string): number {
  if (a === b) return 0
  if (a.length === 0) return b.length
  if (b.length === 0) return a.length

  let prev = Array.from({ length: b.length + 1 }, (_, i) => i)
  let curr = new Array<number>(b.length + 1)

  for (let i = 1; i <= a.length; i++) {
    curr[0] = i
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1
      curr[j] = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost)
    }
    const tmp = prev
    prev = curr
    curr = tmp
  }
  return prev[b.length]
}

function compactName(name: string): string {
  return name
    .normalize('NFKC')
    .replace(/[\s·•\-_.:()[\]]+/g, '')
    .toLowerCase()
}

const LEVEL_SUFFIX_REGEX = /^(.+?)\s*Lv\.?\s*(\d{1,2})$/i

export interface ParsedLevelSuffixItem {
  baseName: string
  level: number
  levelLabel: string
}

/** `리스트레인트 링 Lv4` 같은 레벨 표기 아이템에서 기본 이름과 레벨을 분리한다. */
export function parseLevelSuffixItemName(name: string): ParsedLevelSuffixItem | null {
  const match = LEVEL_SUFFIX_REGEX.exec(name.normalize('NFKC').trim())
  if (!match) return null
  const baseName = match[1].trim()
  const level = Number.parseInt(match[2], 10)
  if (!baseName || !Number.isFinite(level) || level < 1 || level > 10) return null
  return { baseName, level, levelLabel: `Lv${level}` }
}

interface DropVariantGroup {
  readonly variants: readonly string[]
  readonly targetNames: readonly string[]
}

const ETERNEL_TOP_BOX = '에테르넬 모자/상의/하의/견장 상자'
const ETERNEL_BOTTOM_BOX = '에테르넬 장갑/신발/망토 상자'

const DROP_VARIANT_GROUPS: readonly DropVariantGroup[] = [
  {
    targetNames: [ETERNEL_TOP_BOX],
    variants: [
      '에테르넬 나이트헬름',
      '에테르넬 메이지햇',
      '에테르넬 아처햇',
      '에테르넬 시프반다나',
      '에테르넬 파이렛햇',
      '에테르넬 나이트아머',
      '에테르넬 메이지로브',
      '에테르넬 아처후드',
      '에테르넬 시프셔츠',
      '에테르넬 파이렛코트',
      '에테르넬 나이트팬츠',
      '에테르넬 메이지팬츠',
      '에테르넬 아처팬츠',
      '에테르넬 시프팬츠',
      '에테르넬 파이렛팬츠',
      '에테르넬 나이트숄더',
      '에테르넬 메이지숄더',
      '에테르넬 아처숄더',
      '에테르넬 시프숄더',
      '에테르넬 파이렛숄더'
    ]
  },
  {
    targetNames: [ETERNEL_BOTTOM_BOX],
    variants: [
      '에테르넬 나이트글러브',
      '에테르넬 메이지글러브',
      '에테르넬 아처글러브',
      '에테르넬 시프글러브',
      '에테르넬 파이렛글러브',
      '에테르넬 나이트슈즈',
      '에테르넬 메이지슈즈',
      '에테르넬 아처슈즈',
      '에테르넬 시프슈즈',
      '에테르넬 파이렛슈즈',
      '에테르넬 나이트케이프',
      '에테르넬 메이지케이프',
      '에테르넬 아처케이프',
      '에테르넬 시프케이프',
      '에테르넬 파이렛케이프'
    ]
  },
  {
    targetNames: ['저주받은 마도서', '저주받은 마도서 선택 상자'],
    variants: [
      '저주받은 적의 마도서',
      '저주받은 청의 마도서',
      '저주받은 녹의 마도서',
      '저주받은 황의 마도서'
    ]
  },
  {
    targetNames: ['미트라의 분노', '미트라의 분노 선택 상자'],
    variants: [
      '미트라의 분노 : 전사',
      '미트라의 분노 : 궁수',
      '미트라의 분노 : 마법사',
      '미트라의 분노 : 도적',
      '미트라의 분노 : 해적'
    ]
  }
]

interface DropVariantEntry {
  variantName: string
  targetNames: readonly string[]
  defaultTargetName: string
}

const DROP_VARIANT_MAP = new Map<string, DropVariantEntry>()
for (const group of DROP_VARIANT_GROUPS) {
  for (const variantName of group.variants) {
    DROP_VARIANT_MAP.set(compactName(variantName), {
      variantName,
      targetNames: group.targetNames,
      defaultTargetName: group.targetNames[0]
    })
  }
}

/** Collects deduplicated drop item names without general Ledger items like Sol Erda fragments. */
export function buildDropOnlyDictionary(userItemNames: readonly string[]): string[] {
  const seen = new Set<string>()
  const result: string[] = []
  const add = (name: string): void => {
    const trimmed = name.trim()
    if (!trimmed || seen.has(trimmed)) return
    seen.add(trimmed)
    result.push(trimmed)
  }
  const addWithLevelBase = (name: string): void => {
    add(name)
    const parsed = parseLevelSuffixItemName(name)
    if (parsed) add(parsed.baseName)
  }

  for (const name of userItemNames) addWithLevelBase(name)
  for (const name of getQuickRegisterItemNames()) addWithLevelBase(name)
  for (const names of Object.values(BOSS_DROPS)) {
    for (const name of names) addWithLevelBase(name)
  }
  for (const group of DROP_VARIANT_GROUPS) {
    for (const name of group.variants) add(name)
  }
  return result
}

/** Collects deduplicated drop item names from user settings, quick catalog, boss drops, and Sol Erda fragments. */
export function buildDropItemDictionary(userItemNames: readonly string[]): string[] {
  const result = buildDropOnlyDictionary(userItemNames)
  if (!result.includes('솔 에르다 조각')) {
    result.push('솔 에르다 조각')
  }
  return result
}

export interface DropItemCandidate {
  source: 'registered' | 'quick'
  id: string
  name: string
  levelLabel: string
}

export type DropItemMatchResult =
  | {
      allowed: true
      source: 'registered' | 'quick'
      id: string
      name: string
      mappedFrom?: string
      /** 이름에 레벨이 없어 여러 LvN 후보 중 고를 수 있을 때 전체 후보 (2개 이상일 때만) */
      candidates?: readonly DropItemCandidate[]
    }
  | { allowed: false }

interface LevelCandidateEntry extends DropItemCandidate {
  level: number
}

function collectLevelCandidates(
  targetCompact: string,
  registeredItems: ReadonlyArray<{ id: string; name: string }>
): LevelCandidateEntry[] {
  const candidates: LevelCandidateEntry[] = []
  const seenLevels = new Set<number>()

  for (const item of registeredItems) {
    const parsed = parseLevelSuffixItemName(item.name)
    if (!parsed || compactName(parsed.baseName) !== targetCompact || seenLevels.has(parsed.level)) {
      continue
    }
    seenLevels.add(parsed.level)
    candidates.push({
      source: 'registered',
      id: item.id,
      name: item.name,
      level: parsed.level,
      levelLabel: parsed.levelLabel
    })
  }

  const addQuickCandidate = (name: string): void => {
    const parsed = parseLevelSuffixItemName(name)
    if (!parsed || compactName(parsed.baseName) !== targetCompact || seenLevels.has(parsed.level)) {
      return
    }
    seenLevels.add(parsed.level)
    candidates.push({
      source: 'quick',
      id: `catalog__${name}`,
      name,
      level: parsed.level,
      levelLabel: parsed.levelLabel
    })
  }

  for (const quickName of getQuickRegisterItemNames()) addQuickCandidate(quickName)
  for (const bossItems of Object.values(BOSS_DROPS)) {
    for (const bossItem of bossItems) addQuickCandidate(bossItem)
  }

  candidates.sort((a, b) => a.level - b.level)
  return candidates
}

function pickLevelCandidate(
  candidates: readonly LevelCandidateEntry[],
  preferredCandidate?: string
): LevelCandidateEntry {
  if (preferredCandidate) {
    const preferredCompact = compactName(preferredCandidate)
    const matched = candidates.find(
      (candidate) =>
        candidate.id === preferredCandidate || compactName(candidate.name) === preferredCompact
    )
    if (matched) return matched
  }

  const registered = candidates.filter((candidate) => candidate.source === 'registered')
  const registeredLv4 = registered.find((candidate) => candidate.level === 4)
  if (registeredLv4) return registeredLv4
  if (registered.length > 0) return registered[registered.length - 1]

  const quickLv4 = candidates.find((candidate) => candidate.level === 4)
  if (quickLv4) return quickLv4
  return candidates[candidates.length - 1]
}

/** Resolves an OCR item name if registered, in quick/boss catalogs, an opened-box variant, or a level-suffixed ring. */
export function resolveAllowedDropItem(
  itemName: string,
  registeredItems: ReadonlyArray<{ id: string; name: string }>,
  preferredCandidate?: string
): DropItemMatchResult {
  const target = compactName(itemName)
  if (!target) return { allowed: false }

  const registered = registeredItems.find((item) => compactName(item.name) === target)
  if (registered) {
    return {
      allowed: true,
      source: 'registered',
      id: registered.id,
      name: registered.name
    }
  }

  for (const quickName of getQuickRegisterItemNames()) {
    if (compactName(quickName) === target) {
      return {
        allowed: true,
        source: 'quick',
        id: `catalog__${quickName}`,
        name: quickName
      }
    }
  }

  for (const bossItems of Object.values(BOSS_DROPS)) {
    for (const bossItem of bossItems) {
      if (compactName(bossItem) === target) {
        return {
          allowed: true,
          source: 'quick',
          id: `catalog__${bossItem}`,
          name: bossItem
        }
      }
    }
  }

  const variantEntry = DROP_VARIANT_MAP.get(target)
  if (variantEntry) {
    for (const alias of variantEntry.targetNames) {
      const aliasCompact = compactName(alias)
      const registeredTarget = registeredItems.find(
        (item) => compactName(item.name) === aliasCompact
      )
      if (registeredTarget) {
        return {
          allowed: true,
          source: 'registered',
          id: registeredTarget.id,
          name: registeredTarget.name,
          mappedFrom: variantEntry.variantName
        }
      }
    }
    return {
      allowed: true,
      source: 'quick',
      id: `catalog__${variantEntry.defaultTargetName}`,
      name: variantEntry.defaultTargetName,
      mappedFrom: variantEntry.variantName
    }
  }

  const levelCandidates = collectLevelCandidates(target, registeredItems)
  if (levelCandidates.length > 0) {
    const chosen = pickLevelCandidate(levelCandidates, preferredCandidate)
    const candidates: DropItemCandidate[] = levelCandidates.map(
      ({ source, id, name, levelLabel }) => ({ source, id, name, levelLabel })
    )
    return {
      allowed: true,
      source: chosen.source,
      id: chosen.id,
      name: chosen.name,
      ...(candidates.length > 1 ? { candidates } : {})
    }
  }

  return { allowed: false }
}

export interface ItemNameCorrection {
  name: string
  corrected: boolean
  original: string
}

/** Matches OCR item text against app dictionaries and fixes close OCR typos. */
export function correctItemName(
  rawName: string,
  dictionary: readonly string[]
): ItemNameCorrection {
  const original = rawName.trim()
  if (!original || dictionary.length === 0) {
    return { name: original, corrected: false, original }
  }

  const targetCompact = compactName(original)
  if (!targetCompact) {
    return { name: original, corrected: false, original }
  }

  for (const entry of dictionary) {
    if (compactName(entry) === targetCompact) {
      return {
        name: entry,
        corrected: entry !== original,
        original
      }
    }
  }

  let bestEntry: string | null = null
  let bestSimilarity = 0
  let bestDist = Infinity

  for (const entry of dictionary) {
    const candidateCompact = compactName(entry)
    if (!candidateCompact) continue
    const maxLen = Math.max(targetCompact.length, candidateCompact.length)
    const dist = levenshteinDistance(targetCompact, candidateCompact)
    const similarity = 1 - dist / maxLen
    const maxAllowedDist = Math.max(1, Math.floor(maxLen * 0.3))
    if (dist <= maxAllowedDist && similarity >= 0.72) {
      if (similarity > bestSimilarity || (similarity === bestSimilarity && dist < bestDist)) {
        bestSimilarity = similarity
        bestDist = dist
        bestEntry = entry
      }
    }
  }

  if (bestEntry) {
    return {
      name: bestEntry,
      corrected: bestEntry !== original,
      original
    }
  }

  return { name: original, corrected: false, original }
}
