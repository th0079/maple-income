import type {
  UnionArtifactCrystal,
  UnionArtifactEffect,
  UnionArtifactPreset,
  UnionArtifactResponse,
  UnionRaiderResponse
} from '@shared/types'

export interface UnionGradeStep {
  grade: string
  minLevel: number
  raiderCount: number
}

/** 유니온 등급별 요구 레벨과 공격대 투입 가능 캐릭터 수 (메이플스토리 공식 가이드 기준, 낮은 등급부터) */
export const UNION_GRADE_STEPS: readonly UnionGradeStep[] = [
  { grade: '노비스 유니온 1', minLevel: 500, raiderCount: 9 },
  { grade: '노비스 유니온 2', minLevel: 1000, raiderCount: 10 },
  { grade: '노비스 유니온 3', minLevel: 1500, raiderCount: 11 },
  { grade: '노비스 유니온 4', minLevel: 2000, raiderCount: 12 },
  { grade: '노비스 유니온 5', minLevel: 2500, raiderCount: 13 },
  { grade: '베테랑 유니온 1', minLevel: 3000, raiderCount: 18 },
  { grade: '베테랑 유니온 2', minLevel: 3500, raiderCount: 19 },
  { grade: '베테랑 유니온 3', minLevel: 4000, raiderCount: 20 },
  { grade: '베테랑 유니온 4', minLevel: 4500, raiderCount: 21 },
  { grade: '베테랑 유니온 5', minLevel: 5000, raiderCount: 22 },
  { grade: '마스터 유니온 1', minLevel: 5500, raiderCount: 27 },
  { grade: '마스터 유니온 2', minLevel: 6000, raiderCount: 28 },
  { grade: '마스터 유니온 3', minLevel: 6500, raiderCount: 29 },
  { grade: '마스터 유니온 4', minLevel: 7000, raiderCount: 30 },
  { grade: '마스터 유니온 5', minLevel: 7500, raiderCount: 31 },
  { grade: '그랜드 마스터 유니온 1', minLevel: 8000, raiderCount: 36 },
  { grade: '그랜드 마스터 유니온 2', minLevel: 8500, raiderCount: 37 },
  { grade: '그랜드 마스터 유니온 3', minLevel: 9000, raiderCount: 38 },
  { grade: '그랜드 마스터 유니온 4', minLevel: 9500, raiderCount: 39 },
  { grade: '그랜드 마스터 유니온 5', minLevel: 10000, raiderCount: 40 },
  { grade: '슈프림 유니온 1', minLevel: 10500, raiderCount: 41 },
  { grade: '슈프림 유니온 2', minLevel: 11000, raiderCount: 42 },
  { grade: '슈프림 유니온 3', minLevel: 11500, raiderCount: 43 },
  { grade: '슈프림 유니온 4', minLevel: 12000, raiderCount: 44 },
  { grade: '슈프림 유니온 5', minLevel: 12500, raiderCount: 45 }
]

function toUnionLevel(value: number | null | undefined): number | null {
  if (value == null) return null
  const level = Number(value)
  return Number.isFinite(level) ? level : null
}

/** 유니온 레벨로 현재 등급 단계를 찾는다 (노비스 유니온 1 미만이면 null) */
export function getUnionGradeStep(unionLevel: number | null | undefined): UnionGradeStep | null {
  const level = toUnionLevel(unionLevel)
  if (level === null) return null
  let current: UnionGradeStep | null = null
  for (const step of UNION_GRADE_STEPS) {
    if (level < step.minLevel) break
    current = step
  }
  return current
}

export interface UnionNextGradeProgress {
  next: UnionGradeStep
  remainingLevel: number
  /** 현재 등급 요구 레벨 → 다음 등급 요구 레벨 구간의 진행률 (0~1) */
  progress: number
}

/** 다음 등급까지 남은 레벨과 진행률 (최고 등급이거나 레벨을 모르면 null) */
export function getUnionNextGradeProgress(
  unionLevel: number | null | undefined
): UnionNextGradeProgress | null {
  const level = toUnionLevel(unionLevel)
  if (level === null) return null
  const next = UNION_GRADE_STEPS.find((step) => level < step.minLevel)
  if (!next) return null

  const floor = getUnionGradeStep(level)?.minLevel ?? 0
  const span = next.minLevel - floor
  return {
    next,
    remainingLevel: next.minLevel - level,
    progress: span > 0 ? Math.min(1, Math.max(0, (level - floor) / span)) : 0
  }
}

export interface UnionStatePresetView {
  presetNo: number
  stats: string[]
  isActive: boolean
}

export interface UnionStateStatView {
  /** 적용 중인 프리셋 번호 (API가 주지 않으면 null) */
  activePresetNo: number | null
  /** 적용 중인 유니온 스탯 효과 */
  appliedStats: string[]
  presets: UnionStatePresetView[]
}

/** 유니온 스탯(개편 후 포인트 배분 능력치)과 프리셋 목록을 화면용으로 정리한다 */
export function resolveUnionStateStats(raider: UnionRaiderResponse | null): UnionStateStatView {
  const appliedStats = raider?.union_state_stat ?? []
  const activePresetNo =
    typeof raider?.use_preset_no === 'number' && raider.use_preset_no > 0
      ? raider.use_preset_no
      : null

  const presets = [...(raider?.union_state_stat_preset ?? [])]
    .sort((a, b) => a.preset_no - b.preset_no)
    .map((preset) => ({
      presetNo: preset.preset_no,
      stats: preset.union_state_stat ?? [],
      isActive: preset.preset_no === activePresetNo
    }))

  return { activePresetNo, appliedStats, presets }
}

/** 프리셋 탭에 보여줄 스탯. 적용 중인 프리셋은 실제 적용 효과(union_state_stat)를 우선한다 */
export function getUnionStatePresetStats(
  view: UnionStateStatView,
  presetNo: number | null
): string[] {
  const preset = view.presets.find((item) => item.presetNo === presetNo)
  if (!preset) return view.appliedStats
  if (preset.isActive && view.appliedStats.length > 0) return view.appliedStats
  return preset.stats
}

const BASIC_UNION_STAT_PREFIXES = [
  'STR',
  'DEX',
  'INT',
  'LUK',
  '공격력',
  '마력',
  '최대 HP',
  '최대 MP'
]

/** 유니온 스탯 문구가 기본 스탯(주스탯·공마·HP/MP)인지 여부. 나머지는 확장 스탯으로 본다 */
export function isBasicUnionStat(stat: string): boolean {
  const normalized = stat.trim().replace(/^최대\s*(HP|MP)/, '최대 $1')
  return BASIC_UNION_STAT_PREFIXES.some((prefix) => normalized.startsWith(prefix))
}

/**
 * 유니온 스탯 16종 (스킬 71004000~71004015).
 * 화면 순서는 게임 화면 순서(outputPriority), perLevel은 포인트 1당 오르는 수치, 확장 스탯 최대 레벨은 유니온 레벨로 열린다
 */
export interface UnionStatDefinition {
  key: string
  label: string
  kind: 'basic' | 'extended'
  perLevel: number
  /** 화면 수치의 소수 자리와 단위 */
  decimals: number
  unit: '' | '%'
  /** API 문구에서 이 스탯을 찾는 방법 */
  match: (text: string) => boolean
}

const startsWithStat =
  (name: string) =>
  (text: string): boolean =>
    new RegExp(`^${name}\\s*\\d`).test(text)

export const UNION_STAT_DEFINITIONS: readonly UnionStatDefinition[] = [
  {
    key: 'str',
    label: 'STR',
    kind: 'basic',
    perLevel: 5,
    decimals: 0,
    unit: '',
    match: startsWithStat('STR')
  },
  {
    key: 'dex',
    label: 'DEX',
    kind: 'basic',
    perLevel: 5,
    decimals: 0,
    unit: '',
    match: startsWithStat('DEX')
  },
  {
    key: 'int',
    label: 'INT',
    kind: 'basic',
    perLevel: 5,
    decimals: 0,
    unit: '',
    match: startsWithStat('INT')
  },
  {
    key: 'luk',
    label: 'LUK',
    kind: 'basic',
    perLevel: 5,
    decimals: 0,
    unit: '',
    match: startsWithStat('LUK')
  },
  {
    key: 'pad',
    label: '공격력',
    kind: 'basic',
    perLevel: 1,
    decimals: 0,
    unit: '',
    match: startsWithStat('공격력')
  },
  {
    key: 'mad',
    label: '마력',
    kind: 'basic',
    perLevel: 1,
    decimals: 0,
    unit: '',
    match: startsWithStat('마력')
  },
  {
    key: 'mhp',
    label: '최대 HP',
    kind: 'basic',
    perLevel: 250,
    decimals: 0,
    unit: '',
    match: startsWithStat('최대\\s*HP')
  },
  {
    key: 'mmp',
    label: '최대 MP',
    kind: 'basic',
    perLevel: 250,
    decimals: 0,
    unit: '',
    match: startsWithStat('최대\\s*MP')
  },
  {
    key: 'cd',
    label: '크리티컬 데미지',
    kind: 'extended',
    perLevel: 0.5,
    decimals: 2,
    unit: '%',
    match: (text) => text.includes('크리티컬 데미지')
  },
  {
    key: 'boss',
    label: '보스 데미지',
    kind: 'extended',
    perLevel: 1,
    decimals: 0,
    unit: '%',
    match: (text) => text.includes('보스')
  },
  {
    key: 'ignore',
    label: '방어율 무시',
    kind: 'extended',
    perLevel: 1,
    decimals: 0,
    unit: '%',
    match: (text) => text.includes('방어율 무시')
  },
  {
    key: 'cr',
    label: '크리티컬 확률',
    kind: 'extended',
    perLevel: 1,
    decimals: 0,
    unit: '%',
    match: (text) => text.includes('크리티컬 확률')
  },
  {
    key: 'buff',
    label: '버프 지속 시간',
    kind: 'extended',
    perLevel: 1,
    decimals: 0,
    unit: '%',
    match: (text) => /버프\s*지속/.test(text)
  },
  {
    key: 'normal',
    label: '일반몹 데미지',
    kind: 'extended',
    perLevel: 1,
    decimals: 0,
    unit: '%',
    match: (text) => /일반\s*(몬스터|몹)/.test(text)
  },
  {
    key: 'exp',
    label: '획득 경험치',
    kind: 'extended',
    perLevel: 0.25,
    decimals: 1,
    unit: '%',
    match: (text) => text.includes('경험치')
  },
  {
    key: 'asr',
    label: '상태 이상 내성',
    kind: 'extended',
    perLevel: 1,
    decimals: 0,
    unit: '',
    match: (text) => text.includes('상태 이상 내성')
  }
]

export const UNION_BASIC_STAT_MAX_LEVEL = 15

/** 확장 스탯 최대 레벨이 열리는 유니온 레벨 (게임 expandStatLimit) */
const EXTENDED_STAT_LIMITS: ReadonlyArray<{ unionLevel: number; maxLevel: number }> = [
  { unionLevel: 6000, maxLevel: 40 },
  { unionLevel: 5000, maxLevel: 30 },
  { unionLevel: 4000, maxLevel: 20 },
  { unionLevel: 3000, maxLevel: 10 },
  { unionLevel: 2000, maxLevel: 5 }
]

/** 유니온 레벨로 열린 확장 스탯 최대 레벨 (레벨을 모르면 40) */
export function getUnionExtendedStatMaxLevel(unionLevel: number | null | undefined): number {
  if (unionLevel == null || !Number.isFinite(unionLevel)) return 40
  return EXTENDED_STAT_LIMITS.find((limit) => unionLevel >= limit.unionLevel)?.maxLevel ?? 0
}

export interface UnionStatTile {
  definition: UnionStatDefinition
  level: number
  maxLevel: number
  /** 화면 수치 (예: 15, 20.00%, 10.0%) */
  valueText: string
}

export interface UnionStatBoard {
  tiles: UnionStatTile[]
  /** 쓴 포인트 (레벨 합) */
  usedPoints: number
  /** 어느 스탯인지 알 수 없는 문구 (게임에 새 스탯이 생긴 경우) */
  unknown: string[]
}

/** 유니온 스탯 문구(예: "크리티컬 데미지 20.00% 증가")를 게임 화면처럼 스탯 16칸의 레벨·수치로 바꾼다 */
export function buildUnionStatBoard(
  stats: readonly string[],
  unionLevel: number | null | undefined
): UnionStatBoard {
  const levels = new Map<string, number>()
  const unknown: string[] = []
  for (const text of stats) {
    const trimmed = text.trim()
    const definition = UNION_STAT_DEFINITIONS.find((candidate) => candidate.match(trimmed))
    const value = Number(trimmed.match(/\d+(?:\.\d+)?/)?.[0])
    if (!definition || !Number.isFinite(value)) {
      unknown.push(text)
      continue
    }
    levels.set(
      definition.key,
      (levels.get(definition.key) ?? 0) + Math.round(value / definition.perLevel)
    )
  }
  const extendedMax = getUnionExtendedStatMaxLevel(unionLevel)
  const tiles = UNION_STAT_DEFINITIONS.map((definition) => {
    const level = levels.get(definition.key) ?? 0
    const value = level * definition.perLevel
    return {
      definition,
      level,
      maxLevel:
        definition.kind === 'basic' ? UNION_BASIC_STAT_MAX_LEVEL : Math.max(extendedMax, level),
      valueText: `${value.toFixed(definition.decimals)}${definition.unit}`
    }
  })
  return { tiles, usedPoints: tiles.reduce((sum, tile) => sum + tile.level, 0), unknown }
}

export interface GroupedUnionEffect {
  effect: string
  count: number
}

/** 같은 문구의 효과를 묶어 개수를 센다 (많은 순, 같으면 처음 나온 순) */
export function groupUnionEffects(effects: string[]): GroupedUnionEffect[] {
  const counts = new Map<string, number>()
  for (const raw of effects) {
    const effect = raw.trim()
    if (!effect) continue
    counts.set(effect, (counts.get(effect) ?? 0) + 1)
  }
  // Map은 삽입 순서를 지키고 Array.prototype.sort는 안정 정렬이라 동률은 처음 나온 순으로 남는다
  return Array.from(counts, ([effect, count]) => ({ effect, count })).sort(
    (a, b) => b.count - a.count
  )
}

/** 아티팩트 크리스탈 능력치가 유효한지 ('0'이 유효, 기간 만료 시 date_expire가 'expired') */
export function isArtifactCrystalActive(
  crystal: Pick<UnionArtifactCrystal, 'validity_flag' | 'date_expire'>
): boolean {
  // 2026-12-17 패치로 유효 기간이 영구가 되어 두 항목이 null로 온다 — 값이 없으면 활성으로 본다
  return String(crystal.validity_flag ?? '0') === '0' && crystal.date_expire !== 'expired'
}

/** 크리스탈 유효 기간을 'YYYY-MM-DD'로 (없거나 만료 표기면 null) */
export function formatCrystalExpireDate(dateExpire: string | null | undefined): string | null {
  if (!dateExpire || dateExpire === 'expired') return null
  const match = dateExpire.match(/^\d{4}-\d{2}-\d{2}/)
  return match ? match[0] : null
}

export interface UnionArtifactPresetView {
  presetNo: number
  isActive: boolean
  effects: UnionArtifactEffect[]
  crystals: UnionArtifactCrystal[]
  remainAp: number
}

export interface UnionArtifactView {
  activePresetNo: number | null
  /** 프리셋 정보가 없는 응답(2026-12-17 이전 데이터)이면 빈 배열 */
  presets: UnionArtifactPresetView[]
  /** 지금 적용 중인 아티팩트 */
  applied: Omit<UnionArtifactPresetView, 'presetNo' | 'isActive'>
}

/** 유니온 아티팩트 응답을 프리셋별로 정리한다 */
export function resolveUnionArtifact(artifact: UnionArtifactResponse | null): UnionArtifactView {
  const activePresetNo =
    typeof artifact?.use_preset_no === 'number' && artifact.use_preset_no > 0
      ? artifact.use_preset_no
      : null
  const raw = [
    artifact?.union_artifact_preset_1,
    artifact?.union_artifact_preset_2,
    artifact?.union_artifact_preset_3
  ]
  const toView = (
    source: UnionArtifactResponse | UnionArtifactPreset | null | undefined
  ): UnionArtifactView['applied'] => ({
    effects: source?.union_artifact_effect ?? [],
    crystals: source?.union_artifact_crystal ?? [],
    remainAp: source?.union_artifact_remain_ap ?? 0
  })
  // 최상위 값이 비어 오면 적용 중인 프리셋 칸의 값을 쓴다
  const top = toView(artifact)
  const applied =
    top.effects.length === 0 && top.crystals.length === 0 && activePresetNo !== null
      ? toView(raw[activePresetNo - 1] ?? artifact)
      : top

  const presets: UnionArtifactPresetView[] = []
  const hasPresets = raw.some((preset) => !!preset)
  raw.forEach((preset, index) => {
    const isActive = index + 1 === activePresetNo
    // 적용 중인 칸은 비어 와도 넣어 다른 프리셋을 보다가 돌아올 수 있게 한다
    if (!preset && !(isActive && hasPresets)) return
    presets.push({
      presetNo: index + 1,
      isActive,
      ...(preset ? toView(preset) : applied)
    })
  })

  return { activePresetNo, presets, applied }
}

/** 프리셋 탭에 보여줄 아티팩트. 적용 중인 프리셋과 없는 번호는 실제 적용 중인 값을 쓴다 */
export function getUnionArtifactPreset(
  view: UnionArtifactView,
  presetNo: number | null
): UnionArtifactView['applied'] {
  const preset = view.presets.find((item) => item.presetNo === presetNo)
  return !preset || preset.isActive ? view.applied : preset
}
