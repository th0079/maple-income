import { findAchievement } from './achievements'

/**
 * 프로필 배경 (보상). 달성한 업적 수 또는 계정(출석) 레벨이 기준에 닿으면 열린다 (모든 계정 공통).
 * - 고른 배경이 없거나('') 잠겨 있으면 열린 배경 중 가장 높은 등급을 쓴다 (새 배경이 열리면 바로 보인다)
 * - 업적 보상은 메이플 잠재능력 등급·장비 세트와 모험·원소·왕실 컨셉(레트로 픽셀·연금술 설계도·사막의 신기루·심해 산호·진홍 불꽃·프리즘 홀로그램·시간의 회랑·로열 벨벳)을,
 *   레벨 보상은 계절·자연·하늘·사이버·우주 컨셉(파스텔 구름·벚꽃 흩날림·노을빛 하늘·안개 숲·수묵 산수·네온 시티·은하 성운·개기일식 등)을 담았다
 * 그림(색·효과)은 Renderer의 components/Dashboard/pillSkins.ts가 id별로 정한다.
 */

export interface PillSkinRequirement {
  kind: 'achievements' | 'level'
  /** 업적 수 또는 계정 레벨 */
  value: number
}

export interface PillSkinDefinition {
  id: string
  name: string
  requirement: PillSkinRequirement
  description: string
}

/** 해금 판정에 쓰는 지금 기록 */
export interface PillSkinProgress {
  /** 달성한 업적 수 */
  achievements: number
  /** 계정(출석) 레벨 */
  level: number
}

const byAchievements = (value: number): PillSkinRequirement => ({ kind: 'achievements', value })
const byLevel = (value: number): PillSkinRequirement => ({ kind: 'level', value })

/*
 * 목록 순서가 등급이다 (자동은 열린 배경 중 가장 뒤의 것). 두 갈래를 대략 열리는 시기 순으로 섞었다 —
 * 업적: 업데이트 직후 지난 기록으로 수십 개가 달성되므로 10개는 바로, 이후 점점 넓게 (320은 거의 모든 업적)
 * 레벨: 매일 출석·퀘스트면 Lv5 첫날 · Lv10 약 5일 · Lv20 약 2~3주 · Lv50 약 3달, Lv99는 약 1년 걸리는 마지막 보상
 */
export const PILL_SKINS: readonly PillSkinDefinition[] = [
  { id: 'plain', name: '기본', requirement: byAchievements(0), description: '깔끔한 기본 배경' },
  {
    id: 'pastel-cloud',
    name: '파스텔 구름',
    requirement: byLevel(2),
    description: '몽글한 파스텔 구름'
  },
  {
    id: 'retro-pixel',
    name: '레트로 픽셀',
    requirement: byAchievements(5),
    description: '8비트 감성 픽셀 타일'
  },
  { id: 'rare', name: '레어', requirement: byAchievements(10), description: '하늘빛 레어 등급' },
  { id: 'spring', name: '봄 새싹', requirement: byLevel(5), description: '연두와 벚꽃빛 봄' },
  {
    id: 'blueprint',
    name: '연금술 설계도',
    requirement: byAchievements(20),
    description: '청사진 격자 설계도'
  },
  {
    id: 'sakura',
    name: '벚꽃 흩날림',
    requirement: byLevel(8),
    description: '벚꽃잎 흩날리는 분홍빛'
  },
  { id: 'epic', name: '에픽', requirement: byAchievements(30), description: '보랏빛 에픽 등급' },
  { id: 'summer', name: '여름 바다', requirement: byLevel(10), description: '시원한 청록빛 바다' },
  {
    id: 'desert-gold',
    name: '사막의 신기루',
    requirement: byAchievements(45),
    description: '황금 모래와 오아시스'
  },
  {
    id: 'sunset',
    name: '노을빛 하늘',
    requirement: byLevel(15),
    description: '보랏빛·주황빛 매직아워'
  },
  {
    id: 'unique',
    name: '유니크',
    requirement: byAchievements(60),
    description: '빛나는 금빛 유니크 등급'
  },
  { id: 'autumn', name: '가을 단풍', requirement: byLevel(20), description: '붉게 물든 단풍' },
  {
    id: 'deep-sea',
    name: '심해 산호',
    requirement: byAchievements(80),
    description: '물거품 피어오르는 심해'
  },
  {
    id: 'forest-mist',
    name: '안개 숲',
    requirement: byLevel(25),
    description: '반딧불이 맴도는 숲'
  },
  {
    id: 'legendary',
    name: '레전드리',
    requirement: byAchievements(100),
    description: '초록빛이 반짝이는 레전드리 등급'
  },
  { id: 'winter', name: '겨울 눈꽃', requirement: byLevel(30), description: '반짝이는 눈꽃' },
  {
    id: 'crimson-flame',
    name: '진홍 불꽃',
    requirement: byAchievements(120),
    description: '불씨가 피어오르는 화염'
  },
  {
    id: 'ink-wash',
    name: '수묵 산수',
    requirement: byLevel(40),
    description: '한지 위 은은한 수묵화'
  },
  {
    id: 'arcane',
    name: '아케인',
    requirement: byAchievements(140),
    description: '아케인 리버의 밤하늘'
  },
  {
    id: 'hologram',
    name: '프리즘 홀로그램',
    requirement: byAchievements(160),
    description: '영롱하게 흐르는 홀로그램'
  },
  {
    id: 'authentic',
    name: '어센틱',
    requirement: byAchievements(180),
    description: '그란디스의 청록빛과 금빛'
  },
  { id: 'aurora', name: '오로라', requirement: byLevel(50), description: '흐르는 오로라 테두리' },
  {
    id: 'emerald-temple',
    name: '시간의 회랑',
    requirement: byAchievements(205),
    description: '에메랄드 신전과 금빛 광채'
  },
  {
    id: 'neon-cyber',
    name: '네온 시티',
    requirement: byLevel(60),
    description: '네온 격자와 흐르는 테두리'
  },
  { id: 'pitch', name: '칠흑', requirement: byAchievements(230), description: '금테를 두른 칠흑' },
  { id: 'starlight', name: '별빛', requirement: byLevel(70), description: '별이 반짝이는 밤' },
  {
    id: 'royal-velvet',
    name: '로열 벨벳',
    requirement: byAchievements(255),
    description: '와인 벨벳과 샴페인 금장'
  },
  {
    id: 'nebula',
    name: '은하 성운',
    requirement: byLevel(80),
    description: '우주 성운과 반짝이는 별빛'
  },
  {
    id: 'radiance',
    name: '광휘',
    requirement: byAchievements(280),
    description: '흐르는 광휘의 테두리'
  },
  {
    id: 'eclipse',
    name: '개기일식',
    requirement: byLevel(90),
    description: '검은 태양과 타오르는 코로나'
  },
  {
    id: 'maple',
    name: '메이플 마스터',
    requirement: byAchievements(320),
    description: '무지갯빛 테두리의 업적 마지막 보상'
  },
  {
    id: 'golden',
    name: '황금 단풍',
    requirement: byLevel(99),
    description: '계정 만렙의 황금빛 테두리'
  }
]

export function findPillSkin(id: string): PillSkinDefinition | undefined {
  return PILL_SKINS.find((skin) => skin.id === id)
}

/** 달성 기록에서 알려진 업적만 센다 */
export function unlockedAchievementCount(unlocks: Readonly<Record<string, string>>): number {
  return Object.keys(unlocks).filter((id) => !!findAchievement(id)).length
}

function meets(requirement: PillSkinRequirement, progress: PillSkinProgress): boolean {
  return requirement.kind === 'level'
    ? progress.level >= requirement.value
    : progress.achievements >= requirement.value
}

export function isPillSkinUnlocked(id: string, progress: PillSkinProgress): boolean {
  const skin = findPillSkin(id)
  return !!skin && meets(skin.requirement, progress)
}

/** 보여 줄 배경. 고른 배경이 없거나 잠겨 있으면 열린 배경 중 가장 높은 등급(목록의 가장 뒤) */
export function resolveActivePillSkin(
  selectedId: string,
  progress: PillSkinProgress
): PillSkinDefinition {
  if (isPillSkinUnlocked(selectedId, progress)) return findPillSkin(selectedId)!
  const unlocked = PILL_SKINS.filter((skin) => meets(skin.requirement, progress))
  return unlocked[unlocked.length - 1] ?? PILL_SKINS[0]
}

/** kind 갈래에서 값이 oldValue에서 newValue로 오르며 새로 열린 배경 */
export function pillSkinsUnlockedBetween(
  kind: PillSkinRequirement['kind'],
  oldValue: number,
  newValue: number
): PillSkinDefinition[] {
  return PILL_SKINS.filter(
    ({ requirement }) =>
      requirement.kind === kind && requirement.value > oldValue && requirement.value <= newValue
  )
}

/** kind 갈래에서 아직 열지 않은 다음 배경 (모두 열었으면 null) */
export function nextPillSkin(
  kind: PillSkinRequirement['kind'],
  value: number
): PillSkinDefinition | null {
  return (
    PILL_SKINS.filter(({ requirement }) => requirement.kind === kind)
      .sort((a, b) => a.requirement.value - b.requirement.value)
      .find(({ requirement }) => requirement.value > value) ?? null
  )
}

/** 해금 조건 문구 (예: 업적 30개, Lv.20) */
export function pillSkinRequirementLabel(skin: PillSkinDefinition): string {
  return skin.requirement.kind === 'level'
    ? `Lv.${skin.requirement.value}`
    : `업적 ${skin.requirement.value}개`
}
