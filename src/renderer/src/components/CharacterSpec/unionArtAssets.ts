import championStatueFxData from './championStatueFxData.json'
import type { FxData, FxEmitter } from './championStatueFx'

/**
 * 유니온 챔피언·아티팩트 이미지 (webp로 앱에 포함).
 * 넥슨 API는 이름·등급·레벨만 주고 이미지 주소를 주지 않는다. 표에 없는 값은 null을 돌려주고 화면은 글자만 보여 준다
 */
const IMAGE_MODULES = import.meta.glob(
  '../../assets/유니온/{artifact,champion,champion/fx}/*.webp',
  {
    eager: true,
    import: 'default'
  }
) as Record<string, string>

const fxData = championStatueFxData as unknown as FxData

const IMAGE_BY_NAME: Record<string, string> = Object.fromEntries(
  Object.entries(IMAGE_MODULES).map(([path, url]) => [
    (path.split('/').pop() ?? path).replace(/\.webp$/, ''),
    url
  ])
)

type ChampionClassGroup = 'warrior' | 'magician' | 'bowman' | 'thief' | 'pirate'

/** 챔피언 석상은 직업군마다 다르다 (제논은 도적·해적 겸직이라 해적으로 본다) */
const CLASS_GROUPS: Record<ChampionClassGroup, readonly string[]> = {
  warrior: [
    '히어로',
    '팔라딘',
    '다크나이트',
    '소울마스터',
    '미하일',
    '블래스터',
    '데몬슬레이어',
    '데몬어벤져',
    '아란',
    '카이저',
    '아델',
    '제로',
    '렌'
  ],
  magician: [
    '아크메이지(불,독)',
    '아크메이지(썬,콜)',
    '비숍',
    '플레임위자드',
    '배틀메이지',
    '에반',
    '루미너스',
    '일리움',
    '라라',
    '키네시스',
    '레테'
  ],
  bowman: ['보우마스터', '신궁', '패스파인더', '윈드브레이커', '와일드헌터', '메르세데스', '카인'],
  thief: ['나이트로드', '섀도어', '듀얼블레이드', '나이트워커', '팬텀', '카데나', '호영', '칼리'],
  pirate: [
    '바이퍼',
    '캡틴',
    '캐논마스터',
    '캐논슈터',
    '스트라이커',
    '메카닉',
    '제논',
    '은월',
    '엔젤릭버스터',
    '아크'
  ]
}

function normalizeClassName(className: string): string {
  return className.replace(/\s+/g, '')
}

const GROUP_BY_CLASS = new Map<string, ChampionClassGroup>(
  (Object.entries(CLASS_GROUPS) as Array<[ChampionClassGroup, readonly string[]]>).flatMap(
    ([group, classes]) =>
      classes.map((name): [string, ChampionClassGroup] => [normalizeClassName(name), group])
  )
)

export function getChampionClassGroup(className: string): ChampionClassGroup | null {
  return GROUP_BY_CLASS.get(normalizeClassName(className)) ?? null
}

/** C는 등급 0 (석상 없이 빈 받침), SSS는 등급 5 */
const CHAMPION_GRADES = ['C', 'B', 'A', 'S', 'SS', 'SSS'] as const

function getChampionGradeIndex(grade: string): number {
  return CHAMPION_GRADES.indexOf(grade.trim().toUpperCase() as (typeof CHAMPION_GRADES)[number])
}

export function getChampionGradeImage(grade: string): string | null {
  const index = getChampionGradeIndex(grade)
  return index < 0 ? null : (IMAGE_BY_NAME[`grade-${CHAMPION_GRADES[index].toLowerCase()}`] ?? null)
}

/** 직업군·등급에 맞는 석상. 직업을 모르면 빈 받침 */
export function getChampionStatueImage(className: string, grade: string): string | null {
  const index = getChampionGradeIndex(grade)
  if (index < 0) return null
  const group = getChampionClassGroup(className)
  if (index === 0 || !group) return IMAGE_BY_NAME['statue-base'] ?? null
  return IMAGE_BY_NAME[`statue-${group}-${index}`] ?? null
}

/** 석상 그림을 놓는 슬롯 좌표 */
export function getChampionStatueOffset(className: string, grade: string): [number, number] {
  const index = getChampionGradeIndex(grade)
  const group = getChampionClassGroup(className)
  const key = index > 0 && group ? `${group}-${index}` : 'base'
  return fxData.statues[key] ?? fxData.statues.base
}

/** 게임의 챔피언 슬롯 배경 */
export function getChampionSlotImage(): string | null {
  return IMAGE_BY_NAME['slot-bg'] ?? null
}

/** 석상 뒤(등급별 안개)·앞(바닥) 효과. C등급과 모르는 직업은 게임처럼 효과가 없다 */
export function getChampionFxEffects(
  className: string,
  grade: string
): { back: FxEmitter[]; front: FxEmitter[] } | null {
  const index = getChampionGradeIndex(grade)
  const group = getChampionClassGroup(className)
  if (index <= 0 || !group) return null
  return {
    back: fxData.effects[`${group}-${index}`] ?? [],
    front: fxData.effects[`${group}-bottom`] ?? []
  }
}

export function getFxTextureImage(index: number): string | null {
  return IMAGE_BY_NAME[`p${index}`] ?? null
}

/** 휘장 효과 순서(B·A·S·SS·SSS)대로 0~4 */
export function getChampionInsigniaImage(index: number): string | null {
  return IMAGE_BY_NAME[`insignia-${index}`] ?? null
}

const CRYSTAL_SLUGS: Record<string, string> = {
  주황버섯: 'orange-mushroom',
  슬라임: 'slime',
  뿔버섯: 'horny-mushroom',
  스텀프: 'stump',
  스톤골렘: 'stone-golem',
  발록: 'balrog',
  자쿰: 'zakum',
  핑크빈: 'pink-bean',
  파풀라투스: 'papulatus'
}

/** "크리스탈 : 주황버섯"과 레벨(1~5)에 맞는 크리스탈 이미지 */
export function getArtifactCrystalImage(name: string, level: number): string | null {
  const slug = CRYSTAL_SLUGS[name.replace(/^크리스탈\s*:\s*/, '').replace(/\s+/g, '')]
  return slug ? (IMAGE_BY_NAME[`${slug}-${level}`] ?? null) : null
}
