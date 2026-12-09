import type { CharacterBossEntry, Difficulty, ResetType } from '@shared/types'
import { ALL_BOSSES, BOSS_MAP, CHARACTER_WEEKLY_BOSS_LIMIT, bossKey } from '@shared/bossRegistry'

/**
 * 보스 설정의 고정 프리셋 (미리 정해 둔 보스 라인). 위에서 아래로 갈수록 캐릭터가 강해져 잡을 수 있는 보스 라인이 올라간다.
 * 라인 구성·HEXA 환산은 유튜버 지명님 영상 '환산 4만부터 12만까지, 각 보스 구간별 세팅 총 공략!'
 * (https://youtu.be/AWHJ7mvEoKQ)의 보스 구간 16개를 참고한다 (2026-11-09 반영).
 * - 환산(`cut`)은 그 보스 구간을 도전하기 위한 최소치(가성비를 고려한 현실적인 기준)라 카드에 `환산 N만 이상`으로 적는다
 * - 영상은 구간마다 솔격 상한(~보스)·2인·3인 보스·검은 마법사만 적는다. 솔격 상한보다 아래 보스는 라인에 직접 적고,
 *   남는 자리는 SOLO_FILLERS(결정 가격 높은 순)로 주간 12마리를 채운다
 * - 영상의 (보조) 표기(하드 림보·하드 흉성 2인 보조, 하드 벨로나 2인 보조)는 인원만 반영한다
 */

/** [보스 이름, 난이도, 인원(기본 1)] */
type PresetBoss = readonly [name: string, difficulty: Difficulty, partySize?: number]

interface FixedPresetLine {
  name: string
  /** HEXA 환산 주스탯 최소치 */
  cut: string
  /** 영상에 적힌 주간 보스 (솔격 상한 이하 솔격·2인·3인) — 12마리가 안 되면 SOLO_FILLERS로 채운다 */
  bosses: readonly PresetBoss[]
  /** 검은 마법사 (월간) */
  blackMage: PresetBoss
}

/** 솔격 상한 아래에서 남는 자리를 채우는 보스 (결정 가격 높은 순) */
const SOLO_FILLERS: readonly PresetBoss[] = [
  ['진 힐라', '하드'],
  ['듄켈', '하드'],
  ['윌', '하드'],
  ['가디언 엔젤 슬라임', '카오스'],
  ['더스크', '카오스'],
  ['루시드', '하드'],
  ['스우', '하드'],
  ['데미안', '하드'],
  ['파풀라투스', '카오스']
]

/** listed에 없는 이름의 SOLO_FILLERS로 주간 12마리를 채운다 */
const fillWeekly = (listed: readonly PresetBoss[]): PresetBoss[] => {
  const used = new Set(listed.map((boss) => boss[0]))
  const room = Math.max(0, CHARACTER_WEEKLY_BOSS_LIMIT - listed.length)
  return [...listed, ...SOLO_FILLERS.filter((boss) => !used.has(boss[0])).slice(0, room)]
}

const BLACK_MAGE_HARD: PresetBoss = ['검은 마법사', '하드']
const blackMageExtreme = (partySize = 1): PresetBoss => ['검은 마법사', '익스트림', partySize]

const EASY_ADVERSARY: PresetBoss = ['최초의 대적자', '이지']
const NORMAL_ADVERSARY: PresetBoss = ['최초의 대적자', '노멀']
const HARD_ADVERSARY: PresetBoss = ['최초의 대적자', '하드']
const EASY_KALOS: PresetBoss = ['감시자 칼로스', '이지']
const NORMAL_KALOS: PresetBoss = ['감시자 칼로스', '노멀']
const CHAOS_KALOS: PresetBoss = ['감시자 칼로스', '카오스']
const EASY_KALING: PresetBoss = ['카링', '이지']
const NORMAL_KALING: PresetBoss = ['카링', '노멀']
const HARD_KALING: PresetBoss = ['카링', '하드']
const EASY_BELLONA: PresetBoss = ['벨로나', '이지']
const NORMAL_BELLONA: PresetBoss = ['벨로나', '노멀']
const HARD_BELLONA: PresetBoss = ['벨로나', '하드']
const HARD_SEREN: PresetBoss = ['선택받은 세렌', '하드']
const EXTREME_SEREN: PresetBoss = ['선택받은 세렌', '익스트림']
const EXTREME_SWOO: PresetBoss = ['스우', '익스트림']
const NORMAL_RADIANCE: PresetBoss = ['찬란한 흉성', '노멀']
const HARD_RADIANCE: PresetBoss = ['찬란한 흉성', '하드']
const HARD_LIMBO: PresetBoss = ['림보', '하드']
const NORMAL_JUPITER: PresetBoss = ['유피테르', '노멀']

const with2 = (boss: PresetBoss): PresetBoss => [boss[0], boss[1], 2]
const with3 = (boss: PresetBoss): PresetBoss => [boss[0], boss[1], 3]

const FIXED_PRESET_LINES: readonly FixedPresetLine[] = [
  {
    name: '이적자솔',
    cut: '4.05만',
    bosses: [EASY_ADVERSARY, HARD_SEREN, EASY_KALOS],
    blackMage: BLACK_MAGE_HARD
  },
  {
    name: '이카링솔',
    cut: '4.7만',
    bosses: [EASY_KALING, EASY_ADVERSARY, HARD_SEREN, EASY_KALOS],
    blackMage: BLACK_MAGE_HARD
  },
  {
    name: '이벨솔',
    cut: '5만',
    bosses: [EASY_BELLONA, EASY_KALING, EASY_ADVERSARY, HARD_SEREN, EASY_KALOS],
    blackMage: BLACK_MAGE_HARD
  },
  {
    name: '노적자솔',
    cut: '5.83만',
    bosses: [
      NORMAL_ADVERSARY,
      NORMAL_KALOS,
      EASY_BELLONA,
      EASY_KALING,
      HARD_SEREN,
      with2(EXTREME_SWOO),
      with2(NORMAL_RADIANCE)
    ],
    blackMage: blackMageExtreme(4)
  },
  {
    name: '익스우솔',
    cut: '7.06만',
    bosses: [
      EXTREME_SWOO,
      NORMAL_ADVERSARY,
      NORMAL_KALOS,
      EASY_BELLONA,
      EASY_KALING,
      HARD_SEREN,
      with2(NORMAL_RADIANCE),
      ['림보', '노멀', 3]
    ],
    blackMage: blackMageExtreme(3)
  },
  {
    name: '노카링솔',
    cut: '7.65만',
    bosses: [
      NORMAL_KALING,
      NORMAL_RADIANCE,
      EXTREME_SWOO,
      with2(NORMAL_BELLONA),
      with2(CHAOS_KALOS),
      ['림보', '노멀', 3],
      with3(EXTREME_SEREN),
      with3(HARD_ADVERSARY),
      ['발드릭스', '노멀', 3]
    ],
    blackMage: blackMageExtreme(3)
  },
  {
    name: '노카링솔 노림2인',
    cut: '8.13만',
    bosses: [
      NORMAL_KALING,
      NORMAL_RADIANCE,
      EXTREME_SWOO,
      with2(NORMAL_BELLONA),
      with2(CHAOS_KALOS),
      ['림보', '노멀', 2],
      with3(EXTREME_SEREN),
      with3(HARD_ADVERSARY),
      ['발드릭스', '노멀', 3]
    ],
    blackMage: blackMageExtreme(2)
  },
  {
    name: '하카링2인',
    cut: '9.1만',
    bosses: [
      EXTREME_SWOO,
      with2(NORMAL_BELLONA),
      with2(CHAOS_KALOS),
      with2(EXTREME_SEREN),
      with2(HARD_ADVERSARY),
      with2(HARD_KALING),
      ['발드릭스', '노멀', 2],
      with3(HARD_LIMBO),
      with3(HARD_RADIANCE)
    ],
    blackMage: blackMageExtreme(2)
  },
  {
    name: '노벨솔',
    cut: '9.22만',
    bosses: [
      NORMAL_BELLONA,
      EXTREME_SWOO,
      with2(CHAOS_KALOS),
      with2(EXTREME_SEREN),
      with2(HARD_ADVERSARY),
      with2(HARD_KALING),
      ['발드릭스', '노멀', 2],
      with3(HARD_LIMBO),
      with3(HARD_RADIANCE),
      with3(NORMAL_JUPITER)
    ],
    blackMage: blackMageExtreme(2)
  },
  {
    name: '카칼솔',
    cut: '9.72만',
    bosses: [
      CHAOS_KALOS,
      EXTREME_SWOO,
      with2(EXTREME_SEREN),
      with2(HARD_ADVERSARY),
      with2(HARD_KALING),
      ['발드릭스', '노멀', 2],
      with3(HARD_LIMBO),
      with3(HARD_RADIANCE),
      with3(HARD_BELLONA),
      with3(NORMAL_JUPITER)
    ],
    blackMage: blackMageExtreme(2)
  },
  {
    name: '카칼솔 익검솔',
    cut: '10.21만',
    bosses: [
      CHAOS_KALOS,
      EXTREME_SWOO,
      with2(EXTREME_SEREN),
      with2(HARD_ADVERSARY),
      with2(HARD_KALING),
      with2(NORMAL_JUPITER),
      with2(HARD_LIMBO),
      with2(HARD_RADIANCE),
      with3(HARD_BELLONA),
      ['발드릭스', '하드', 3]
    ],
    blackMage: blackMageExtreme()
  },
  {
    name: '하적솔',
    cut: '11.2만',
    bosses: [
      EXTREME_SEREN,
      HARD_KALING,
      HARD_ADVERSARY,
      EXTREME_SWOO,
      with2(HARD_LIMBO),
      with2(HARD_RADIANCE),
      with2(NORMAL_JUPITER),
      with2(HARD_BELLONA),
      ['발드릭스', '하드', 3],
      ['감시자 칼로스', '익스트림', 3]
    ],
    blackMage: blackMageExtreme()
  },
  {
    name: '익적3인',
    cut: '11.43만',
    bosses: [
      EXTREME_SEREN,
      HARD_KALING,
      EXTREME_SWOO,
      with2(HARD_LIMBO),
      with2(HARD_RADIANCE),
      with2(NORMAL_JUPITER),
      with2(HARD_BELLONA),
      ['발드릭스', '하드', 2],
      ['감시자 칼로스', '익스트림', 3],
      ['최초의 대적자', '익스트림', 3]
    ],
    blackMage: blackMageExtreme()
  },
  {
    name: '노유솔',
    cut: '11.82만',
    bosses: [
      EXTREME_SEREN,
      HARD_KALING,
      NORMAL_JUPITER,
      EXTREME_SWOO,
      with2(HARD_LIMBO),
      with2(HARD_RADIANCE),
      with2(HARD_BELLONA),
      ['발드릭스', '하드', 2],
      ['감시자 칼로스', '익스트림', 2],
      ['최초의 대적자', '익스트림', 3]
    ],
    blackMage: blackMageExtreme()
  },
  {
    name: '하림솔',
    cut: '12.21만',
    bosses: [
      HARD_RADIANCE,
      HARD_LIMBO,
      EXTREME_SEREN,
      HARD_KALING,
      NORMAL_JUPITER,
      EXTREME_SWOO,
      with2(HARD_BELLONA),
      ['발드릭스', '하드', 2],
      ['감시자 칼로스', '익스트림', 2],
      ['최초의 대적자', '익스트림', 3]
    ],
    blackMage: blackMageExtreme()
  },
  {
    name: '하벨솔',
    cut: '12.64만',
    bosses: [
      HARD_BELLONA,
      HARD_RADIANCE,
      HARD_LIMBO,
      EXTREME_SEREN,
      EXTREME_SWOO,
      ['발드릭스', '하드', 2],
      ['감시자 칼로스', '익스트림', 2],
      ['최초의 대적자', '익스트림', 2],
      ['유피테르', '하드', 3],
      ['카링', '익스트림', 3]
    ],
    blackMage: blackMageExtreme()
  }
]

export interface FixedPresetBoss {
  name: string
  difficulty: Difficulty
  partySize: number
  resetType: ResetType
  price: number
}

export interface FixedBossPreset {
  id: string
  name: string
  /** HEXA 환산 주스탯 최소치 (예: 4.05만) */
  cut: string
  /** 주간 보스(1인당 수익 높은 순) → 월간 보스 */
  bosses: FixedPresetBoss[]
}

function toPresetBoss([name, difficulty, partySize = 1]: PresetBoss): FixedPresetBoss {
  const template = ALL_BOSSES.find((boss) => boss.name === name && boss.difficulty === difficulty)
  if (!template) throw new Error(`고정 프리셋에 없는 보스: ${name} ${difficulty}`)
  return { name, difficulty, partySize, resetType: template.resetType, price: template.price }
}

const perPerson = (boss: FixedPresetBoss): number => boss.price / boss.partySize

function sortForDisplay(bosses: readonly FixedPresetBoss[]): FixedPresetBoss[] {
  const weekly = bosses.filter((boss) => boss.resetType !== 'monthly')
  const monthly = bosses.filter((boss) => boss.resetType === 'monthly')
  return [...weekly.sort((a, b) => perPerson(b) - perPerson(a)), ...monthly]
}

/** 프리셋 카드의 한달 수익에 넣는 주간 수익 횟수 */
export const PRESET_WEEKS_PER_MONTH = 4

/**
 * 프리셋 카드의 1인 수익: 주간·월간은 각 주기 보스의 결정 가격 ÷ 인원 합 (일간·시즌은 넣지 않는다),
 * 한달은 주간 4주 + 월간
 */
export function presetIncomeByCycle(bosses: readonly FixedPresetBoss[]): {
  weekly: number
  monthly: number
  month: number
} {
  const sumOf = (type: ResetType): number =>
    bosses.filter((boss) => boss.resetType === type).reduce((sum, boss) => sum + perPerson(boss), 0)
  const weekly = sumOf('weekly')
  const monthly = sumOf('monthly')
  return { weekly, monthly, month: weekly * PRESET_WEEKS_PER_MONTH + monthly }
}

/** 프리셋 목록 정렬 기준: 주간·월간 1인 수익 합 */
export function presetIncome(bosses: readonly FixedPresetBoss[]): number {
  const { weekly, monthly } = presetIncomeByCycle(bosses)
  return weekly + monthly
}

const CYCLE_ORDER: Record<ResetType, number> = { weekly: 0, daily: 1, monthly: 2, seasonal: 3 }

/** 저장한 프리셋(내 프리셋)의 보스를 간편 프리셋 카드 모양으로: 주간(1인 수익 높은 순) → 일간 → 월간 → 시즌, 모르는 보스는 뺀다 */
export function presetBossesFromEntries(entries: readonly CharacterBossEntry[]): FixedPresetBoss[] {
  const bosses = entries.flatMap((entry): FixedPresetBoss[] => {
    const template = BOSS_MAP.get(entry.bossKey)
    if (!template) return []
    return [
      {
        name: template.name,
        difficulty: template.difficulty,
        partySize: entry.partySize,
        resetType: template.resetType,
        price: template.price
      }
    ]
  })
  return bosses.sort(
    (a, b) => CYCLE_ORDER[a.resetType] - CYCLE_ORDER[b.resetType] || perPerson(b) - perPerson(a)
  )
}

export const FIXED_BOSS_PRESETS: readonly FixedBossPreset[] = FIXED_PRESET_LINES.map(
  (line, index) => ({
    id: `fixed-${index + 1}`,
    name: line.name,
    cut: line.cut,
    bosses: sortForDisplay([...fillWeekly(line.bosses), line.blackMage].map(toPresetBoss))
  })
)

/**
 * 고정 프리셋을 지금 보스 목록에 적용한다. 일간 보스는 그대로 두고 주간 보스는 프리셋으로 바꾸며,
 * 월간 보스는 프리셋에 있을 때만 바꾼다. 이미 있던 같은 보스·난이도는 이번 주기 클리어 기록을 이어받고 인원만 바꾼다
 */
export function applyFixedPreset(
  current: readonly CharacterBossEntry[],
  preset: FixedBossPreset,
  resetTypeOf: (key: string) => ResetType | undefined
): CharacterBossEntry[] {
  const presetHasMonthly = preset.bosses.some((boss) => boss.resetType === 'monthly')
  const kept = current.filter((entry) => {
    const type = resetTypeOf(entry.bossKey)
    if (type === 'daily') return true
    if (type === 'monthly') return !presetHasMonthly
    return false
  })
  const existing = new Map(current.map((entry) => [entry.bossKey, entry]))
  const fromPreset = preset.bosses.map((boss): CharacterBossEntry => {
    const key = bossKey(boss.name, boss.difficulty)
    const same = existing.get(key)
    return same
      ? { ...same, partySize: boss.partySize }
      : {
          bossKey: key,
          partySize: boss.partySize,
          isCleared: false,
          clearedAt: null,
          clearState: 'pending'
        }
  })
  return [...kept, ...fromPreset]
}
