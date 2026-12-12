import type { Difficulty } from '@shared/types'
import { getItemIconUrlByItemId } from '@shared/itemIcon'
import { BOSS_DROPS_BY_DIFFICULTY } from './bossDropData'
import { getDropImage } from './dropItemImage'

/**
 * 보스·난이도별 그 밖의 보상 (메멘토 큐브, 솔 에르다의 기운, 로이드, 에리온의 조각, 의자, 펫, 보스 전용 재료 등).
 * 주요 드롭(드롭 아이템 불러오기·시세 등록 대상)은 bossDropData.ts 에 있다.
 * 출처: https://maplestory.nexon.com/Guide/N23GameInformation/Articles/459 (보스별 주요 보상 그림의 난이도별 칸, 2026-12-09 확인)
 */
export const BOSS_OTHER_REWARDS_BY_DIFFICULTY: Record<
  string,
  Partial<Record<Difficulty, string[]>>
> = {
  파풀라투스: {
    노멀: ['파풀라투스의 시계 의자'],
    카오스: ['메멘토 브론즈 에디셔널 큐브', '파풀라투스의 시계 의자']
  },
  힐라: {
    노멀: ['[펫 상자] 다크 소울'],
    하드: ['[펫 상자] 다크 소울']
  },
  피에르: {
    노멀: ['즐거운 피에르'],
    카오스: ['조롱의 조각', '메멘토 브론즈 에디셔널 큐브', '즐거운 피에르']
  },
  반반: {
    노멀: ['반반과 함께'],
    카오스: ['시간의 조각', '메멘토 브론즈 에디셔널 큐브', '반반과 함께']
  },
  블러디퀸: {
    노멀: ['무서워요 퀸'],
    카오스: ['절규의 조각', '메멘토 브론즈 에디셔널 큐브', '무서워요 퀸']
  },
  벨룸: {
    노멀: ['기암괴석 의자'],
    카오스: ['파멸의 조각', '메멘토 브론즈 에디셔널 큐브', '기암괴석 의자']
  },
  아카이럼: {
    이지: ['태초의 정수'],
    노멀: ['태초의 정수']
  },
  매그너스: {
    하드: ['매그너스 코인', '메멘토 브론즈 에디셔널 큐브']
  },
  시그너스: {
    노멀: ['검은 파괴의 조각', '검은 수호의 조각']
  },
  스우: {
    노멀: ['특수형 에너지 코어(S급)', '메멘토 브론즈 에디셔널 큐브'],
    하드: [
      '특수형 에너지 코어(S급)',
      '스우로이드',
      '메멘토 브론즈 에디셔널 큐브',
      '희미한 솔 에르다의 기운'
    ],
    익스트림: ['섬멸병기 스우로이드', '희미한 솔 에르다의 기운', '솔 에르다의 기운']
  },
  데미안: {
    노멀: ['뒤틀린 낙인의 영혼석', '메멘토 브론즈 에디셔널 큐브'],
    하드: [
      '뒤틀린 낙인의 영혼석',
      '데미안로이드',
      '메멘토 브론즈 에디셔널 큐브',
      '희미한 솔 에르다의 기운'
    ]
  },
  '가디언 엔젤 슬라임': {
    노멀: ['메멘토 브론즈 에디셔널 큐브'],
    카오스: ['메멘토 실버 큐브', '메멘토 브론즈 에디셔널 큐브', '희미한 솔 에르다의 기운']
  },
  루시드: {
    이지: ['메멘토 브론즈 에디셔널 큐브'],
    노멀: ['나비날개 물방울석', '메멘토 브론즈 에디셔널 큐브'],
    하드: [
      '나비날개 물방울석',
      '루시드로이드',
      '메멘토 실버 큐브',
      '메멘토 브론즈 에디셔널 큐브',
      '희미한 솔 에르다의 기운'
    ]
  },
  윌: {
    이지: ['메멘토 브론즈 에디셔널 큐브'],
    노멀: ['코브웹 물방울석', '메멘토 브론즈 에디셔널 큐브'],
    하드: [
      '코브웹 물방울석',
      '거울세계의 코어 젬스톤',
      '메멘토 실버 큐브',
      '메멘토 브론즈 에디셔널 큐브',
      '희미한 솔 에르다의 기운'
    ]
  },
  더스크: {
    노멀: ['메멘토 브론즈 에디셔널 큐브'],
    카오스: ['메멘토 실버 큐브', '메멘토 브론즈 에디셔널 큐브', '희미한 솔 에르다의 기운']
  },
  '진 힐라': {
    노멀: ['메멘토 실버 큐브', '메멘토 브론즈 에디셔널 큐브', '희미한 솔 에르다의 기운'],
    하드: ['메멘토 실버 큐브', '메멘토 브론즈 에디셔널 큐브', '희미한 솔 에르다의 기운']
  },
  듄켈: {
    노멀: ['메멘토 브론즈 에디셔널 큐브'],
    하드: ['메멘토 실버 큐브', '메멘토 브론즈 에디셔널 큐브', '희미한 솔 에르다의 기운']
  },
  '검은 마법사': {
    하드: [
      '메멘토 실버 큐브',
      '메멘토 브론즈 에디셔널 큐브',
      '희미한 솔 에르다의 기운',
      '솔 에르다의 기운'
    ],
    익스트림: ['희미한 솔 에르다의 기운', '짙은 솔 에르다의 기운']
  },
  '선택받은 세렌': {
    노멀: ['메멘토 실버 큐브', '메멘토 브론즈 에디셔널 큐브', '희미한 솔 에르다의 기운'],
    하드: [
      '미트라의 코어 젬스톤',
      '메멘토 골드 큐브',
      '메멘토 브론즈 에디셔널 큐브',
      '희미한 솔 에르다의 기운',
      '솔 에르다의 기운'
    ],
    익스트림: [
      '미트라의 코어 젬스톤',
      '희미한 솔 에르다의 기운',
      '짙은 솔 에르다의 기운',
      '에리온의 조각'
    ]
  },
  '감시자 칼로스': {
    이지: ['메멘토 골드 큐브', '메멘토 브론즈 에디셔널 큐브', '솔 에르다의 기운'],
    노멀: [
      '남겨진 칼로스의 의지 조각',
      '니키로이드',
      '메멘토 골드 큐브',
      '희미한 솔 에르다의 기운',
      '솔 에르다의 기운'
    ],
    카오스: ['남겨진 칼로스의 의지', '니키로이드', '솔 에르다의 기운'],
    익스트림: [
      '남겨진 칼로스의 의지',
      '니키로이드',
      '솔 에르다의 기운',
      '짙은 솔 에르다의 기운',
      '에리온의 조각'
    ]
  },
  '최초의 대적자': {
    이지: ['메멘토 골드 큐브', '메멘토 브론즈 에디셔널 큐브', '솔 에르다의 기운'],
    노멀: [
      '이어진 고대의 결의 조각',
      '대적자로이드',
      '메멘토 골드 큐브',
      '희미한 솔 에르다의 기운',
      '솔 에르다의 기운'
    ],
    하드: [
      '이어진 고대의 결의',
      '대적자로이드',
      '희미한 솔 에르다의 기운',
      '솔 에르다의 기운',
      '에리온의 조각'
    ],
    익스트림: ['이어진 고대의 결의', '대적자로이드', '짙은 솔 에르다의 기운', '에리온의 조각']
  },
  카링: {
    이지: [
      '뒤엉킨 흉수의 고리 조각',
      '메멘토 골드 큐브',
      '메멘토 브론즈 에디셔널 큐브',
      '솔 에르다의 기운'
    ],
    노멀: [
      '뒤엉킨 흉수의 고리 조각',
      '카링로이드',
      '메멘토 골드 큐브',
      '희미한 솔 에르다의 기운',
      '솔 에르다의 기운'
    ],
    하드: ['뒤엉킨 흉수의 고리', '카링로이드', '솔 에르다의 기운', '에리온의 조각'],
    익스트림: ['뒤엉킨 흉수의 고리', '카링로이드', '짙은 솔 에르다의 기운', '에리온의 조각']
  },
  벨로나: {
    이지: ['메멘토 골드 큐브', '희미한 솔 에르다의 기운', '솔 에르다의 기운'],
    노멀: ['저주받은 원혼의 잔재', '벨로나로이드', '희미한 솔 에르다의 기운', '솔 에르다의 기운'],
    하드: [
      '저주받은 원혼의 잔재',
      '벨로나로이드',
      '희미한 솔 에르다의 기운',
      '짙은 솔 에르다의 기운',
      '에리온의 조각'
    ]
  },
  '찬란한 흉성': {
    노멀: [
      '황홀한 환상의 단편 조각',
      '흉성 로이드',
      '메멘토 골드 큐브',
      '희미한 솔 에르다의 기운',
      '솔 에르다의 기운'
    ],
    하드: [
      '황홀한 환상의 단편',
      '흉성 로이드',
      '희미한 솔 에르다의 기운',
      '솔 에르다의 기운',
      '에리온의 조각'
    ]
  },
  림보: {
    노멀: ['왜곡된 욕망의 결정', '림보로이드', '희미한 솔 에르다의 기운', '솔 에르다의 기운'],
    하드: [
      '왜곡된 욕망의 결정',
      '림보로이드',
      '희미한 솔 에르다의 기운',
      '짙은 솔 에르다의 기운',
      '에리온의 조각'
    ],
    익스트림: ['왜곡된 욕망의 결정', '림보로이드', '짙은 솔 에르다의 기운', '에리온의 조각']
  },
  발드릭스: {
    노멀: ['영원한 충성의 흔적', '발드릭스로이드', '솔 에르다의 기운'],
    하드: [
      '영원한 충성의 흔적',
      '발드릭스로이드',
      '희미한 솔 에르다의 기운',
      '짙은 솔 에르다의 기운',
      '에리온의 조각'
    ],
    익스트림: ['영원한 충성의 흔적', '발드릭스로이드', '짙은 솔 에르다의 기운', '에리온의 조각']
  },
  유피테르: {
    노멀: [
      '뒤틀린 갈망의 편린',
      '유피테르로이드',
      '희미한 솔 에르다의 기운',
      '솔 에르다의 기운',
      '에리온의 조각'
    ],
    하드: [
      '뒤틀린 갈망의 편린',
      '유피테르로이드',
      '희미한 솔 에르다의 기운',
      '짙은 솔 에르다의 기운',
      '에리온의 조각'
    ]
  },
  // 시즌 보스 (챌린저스 월드). 공식 보상 그림에 없어 웹 정리글 기준 (2026-12-10 확인):
  // https://www.ginfohub.com/2026/08/blog-post_586.html, https://www.hiki-trivia.com/2026/07/blog-post_04.html, 나무위키 카이 보스 몬스터 문서
  메이린: {
    노멀: [
      '황금 메소 주머니',
      '메이린의 하급 솔 에르다 조각 상자',
      '메이린의 칠흑의 장신구 상자',
      '솔 에르다의 기운'
    ],
    하드: [
      '황금 메소 주머니',
      '메이린의 상급 솔 에르다 조각 상자',
      '변화하는 운명의 파편',
      '메이린의 칠흑의 장신구 상자',
      '메이린의 에테르넬 방어구 상자',
      '운명의 에테르넬 방어구 상자',
      '솔 에르다의 기운'
    ]
  },
  카이: {
    노멀: [
      '황금 메소 주머니',
      '카이의 하급 솔 에르다 조각 상자',
      '카이의 칠흑의 장신구 상자',
      '솔 에르다의 기운'
    ],
    하드: [
      '황금 메소 주머니',
      '카이의 상급 솔 에르다 조각 상자',
      '불안정한 시간의 파편',
      '카이의 칠흑의 장신구 상자',
      '카이의 에테르넬 방어구 상자',
      '시간의 에테르넬 방어구 상자',
      '솔 에르다의 기운'
    ]
  }
  // TODO(수동 에셋): 힐데 드롭 상자 그림(assets/boss-reward/*.png)이 들어오면 힐데 보상을 추가한다 (updates/briefs 참고)
}

/** 시즌 보스 주요 보상 (말풍선에서 드롭 자리에 보여 준다, 수량은 확인된 것만) */
const SEASON_BOSS_MAIN_REWARDS: Record<
  string,
  Partial<Record<Difficulty, { name: string; count?: number }[]>>
> = {
  메이린: {
    노멀: [
      { name: '황금 메소 주머니', count: 30 },
      { name: '메이린의 하급 솔 에르다 조각 상자' },
      { name: '메이린의 칠흑의 장신구 상자' }
    ],
    하드: [
      { name: '황금 메소 주머니', count: 60 },
      { name: '메이린의 상급 솔 에르다 조각 상자' },
      { name: '메이린의 칠흑의 장신구 상자' },
      { name: '메이린의 에테르넬 방어구 상자' },
      { name: '운명의 에테르넬 방어구 상자' }
    ]
  },
  카이: {
    노멀: [
      { name: '황금 메소 주머니', count: 30 },
      { name: '카이의 하급 솔 에르다 조각 상자' },
      { name: '카이의 칠흑의 장신구 상자' }
    ],
    하드: [
      { name: '황금 메소 주머니', count: 60 },
      { name: '카이의 상급 솔 에르다 조각 상자' },
      { name: '카이의 칠흑의 장신구 상자' },
      { name: '카이의 에테르넬 방어구 상자' },
      { name: '시간의 에테르넬 방어구 상자' }
    ]
  }
}

/** 그 밖의 보상 이름 → 아이템 번호 (넥슨 아이콘 주소를 만든다, @shared/itemIcon). 번호가 없는 보상은 assets/boss-reward 그림을 쓴다 */
export const BOSS_OTHER_REWARD_ITEM_IDS: Readonly<Record<string, string>> = {
  '파풀라투스의 시계 의자': '03016206',
  '[펫 상자] 다크 소울': '02430690',
  '즐거운 피에르': '03010513',
  '반반과 함께': '03010512',
  '기암괴석 의자': '03010515',
  '매그너스 코인': '04310058',
  스우로이드: '01662053',
  '희미한 솔 에르다의 기운': '02636420',
  '섬멸병기 스우로이드': '01662213',
  '솔 에르다의 기운': '02636421',
  데미안로이드: '01662088',
  루시드로이드: '01662111',
  '짙은 솔 에르다의 기운': '02636422',
  니키로이드: '01662206',
  대적자로이드: '01662267',
  '뒤엉킨 흉수의 고리 조각': '02636607',
  '이어진 고대의 결의 조각': '02830305',
  '메멘토 브론즈 에디셔널 큐브': '02730034',
  '메멘토 실버 큐브': '02711032',
  '메멘토 골드 큐브': '02711033',
  '무서워요 퀸': '03010514',
  '흉성 로이드': '01662303',
  // 게임에 없는 묶음 이름은 공식 보상 안내 그림의 세트 대표 아이콘
  '네크로 무기 상자': '01382159',
  '네크로 방어구 상자': '01382159',
  '노바 무기 상자': '01132169',
  '노바 방어구 상자': '01132169',
  '로얄 반 레온 무기 상자': '01213013',
  카링로이드: '01662198',
  벨로나로이드: '01662322',
  림보로이드: '01662224',
  발드릭스로이드: '01662245',
  유피테르로이드: '01662304'
}

const rewardModules = import.meta.glob<{ default: string }>('../assets/boss-reward/*.png', {
  eager: true
})
const REWARD_IMAGES: Record<string, string> = {}
for (const [path, mod] of Object.entries(rewardModules)) {
  REWARD_IMAGES[
    path
      .split('/')
      .pop()!
      .replace(/\.png$/, '')
  ] = mod.default
}

/** 그 밖의 보상 그림: 앱에 넣은 그림 → 넥슨 아이콘 주소 → 드롭 아이템 그림. 없으면 null */
export function getBossOtherRewardImage(name: string): string | null {
  if (REWARD_IMAGES[name]) return REWARD_IMAGES[name]
  const itemId = BOSS_OTHER_REWARD_ITEM_IDS[name]
  return itemId ? getItemIconUrlByItemId(itemId) : (getDropImage(name) ?? null)
}

const ERION_FRAGMENT = '에리온의 조각'
const MEMENTO_CUBE_ORDER = ['메멘토 브론즈 에디셔널 큐브', '메멘토 실버 큐브', '메멘토 골드 큐브']
/** 솔 에르다의 기운 (낮은 단계부터) */
const SOL_ERDA_NAMES = ['희미한 솔 에르다의 기운', '솔 에르다의 기운', '짙은 솔 에르다의 기운']

/** 보스·난이도별 지급 수량 */
export interface BossRewardAmounts {
  /** 솔 에르다의 기운 */
  solErda?: number
  /** 에리온의 조각 */
  erion?: number
  /** 보스 고유 재료의 조각 (BOSS_UNIQUE_MATERIALS.fragment) */
  fragment?: number
  /** 보스 고유 재료 (BOSS_UNIQUE_MATERIALS.material) */
  material?: number
}

/** 보스·난이도별 지급 수량 (사용자 정리 수량표, 2026-12-10) */
export const BOSS_REWARD_AMOUNTS: Record<string, Partial<Record<Difficulty, BossRewardAmounts>>> = {
  스우: {
    하드: { solErda: 50 },
    익스트림: { solErda: 280 }
  },
  데미안: {
    하드: { solErda: 50 }
  },
  루시드: {
    하드: { solErda: 50 }
  },
  '진 힐라': {
    노멀: { solErda: 70 },
    하드: { solErda: 120 }
  },
  듄켈: {
    하드: { solErda: 120 }
  },
  윌: {
    하드: { solErda: 50 }
  },
  '가디언 엔젤 슬라임': {
    카오스: { solErda: 70 }
  },
  더스크: {
    카오스: { solErda: 100 }
  },
  '선택받은 세렌': {
    노멀: { solErda: 150 },
    하드: { solErda: 220 },
    익스트림: { solErda: 560, erion: 30 }
  },
  '검은 마법사': {
    하드: { solErda: 300 },
    익스트림: { solErda: 600 }
  },
  '감시자 칼로스': {
    이지: { solErda: 200 },
    노멀: { solErda: 250, fragment: 3 },
    카오스: { solErda: 400, material: 5 },
    익스트림: { solErda: 700, erion: 180, material: 14 }
  },
  카링: {
    이지: { solErda: 200, fragment: 1 },
    노멀: { solErda: 300, fragment: 5 },
    하드: { solErda: 500, erion: 60, material: 7 },
    익스트림: { solErda: 800, erion: 480, material: 18 }
  },
  '최초의 대적자': {
    이지: { solErda: 200 },
    노멀: { solErda: 280, fragment: 4 },
    하드: { solErda: 450, erion: 30, material: 6 },
    익스트림: { solErda: 750, erion: 240, material: 16 }
  },
  벨로나: {
    이지: { solErda: 200 },
    노멀: { solErda: 290, material: 1 },
    하드: { solErda: 590, erion: 100, material: 2 }
  },
  '찬란한 흉성': {
    노멀: { solErda: 380, fragment: 6 },
    하드: { solErda: 550, erion: 90, material: 18 }
  },
  림보: {
    노멀: { solErda: 400, material: 1 },
    하드: { solErda: 600, erion: 60, material: 2 },
    익스트림: { solErda: 900, erion: 510, material: 5 }
  },
  발드릭스: {
    노멀: { solErda: 450, material: 1 },
    하드: { solErda: 650, erion: 120, material: 2 },
    익스트림: { solErda: 1000, erion: 540, material: 5 }
  },
  유피테르: {
    노멀: { solErda: 450, erion: 45, material: 1 },
    하드: { solErda: 760, erion: 360, material: 2 }
  },
  // 시즌 보스: 웹 정리글 기준 (BOSS_OTHER_REWARDS_BY_DIFFICULTY 출처)
  메이린: {
    노멀: { solErda: 400 },
    하드: { solErda: 550, material: 2 }
  },
  카이: {
    노멀: { solErda: 400 },
    하드: { solErda: 550, material: 2 }
  }
}

/** 수량을 매기는 보스 고유 재료: 조각(2개를 합치면 재료 1개) → 재료 */
export const BOSS_UNIQUE_MATERIALS: Record<string, { fragment?: string; material: string }> = {
  '감시자 칼로스': { fragment: '남겨진 칼로스의 의지 조각', material: '남겨진 칼로스의 의지' },
  카링: { fragment: '뒤엉킨 흉수의 고리 조각', material: '뒤엉킨 흉수의 고리' },
  '최초의 대적자': { fragment: '이어진 고대의 결의 조각', material: '이어진 고대의 결의' },
  벨로나: { material: '저주받은 원혼의 잔재' },
  '찬란한 흉성': { fragment: '황홀한 환상의 단편 조각', material: '황홀한 환상의 단편' },
  림보: { material: '왜곡된 욕망의 결정' },
  발드릭스: { material: '영원한 충성의 흔적' },
  유피테르: { material: '뒤틀린 갈망의 편린' },
  메이린: { material: '변화하는 운명의 파편' },
  카이: { material: '불안정한 시간의 파편' }
}

/**
 * 보스·난이도별 메멘토 큐브 지급 수량 (보스 리워드 개편 기준).
 * 출처: https://matsu1207.tistory.com/1173 (2026-09-14 수정)
 */
export const BOSS_MEMENTO_CUBES: Record<
  string,
  Partial<Record<Difficulty, Record<string, number>>>
> = {
  매그너스: {
    하드: { '메멘토 브론즈 에디셔널 큐브': 1 }
  },
  피에르: {
    카오스: { '메멘토 브론즈 에디셔널 큐브': 1 }
  },
  반반: {
    카오스: { '메멘토 브론즈 에디셔널 큐브': 1 }
  },
  블러디퀸: {
    카오스: { '메멘토 브론즈 에디셔널 큐브': 1 }
  },
  벨룸: {
    카오스: { '메멘토 브론즈 에디셔널 큐브': 1 }
  },
  파풀라투스: {
    카오스: { '메멘토 브론즈 에디셔널 큐브': 1 }
  },
  스우: {
    노멀: { '메멘토 브론즈 에디셔널 큐브': 3 },
    하드: { '메멘토 브론즈 에디셔널 큐브': 6 }
  },
  데미안: {
    노멀: { '메멘토 브론즈 에디셔널 큐브': 3 },
    하드: { '메멘토 브론즈 에디셔널 큐브': 6 }
  },
  '가디언 엔젤 슬라임': {
    노멀: { '메멘토 브론즈 에디셔널 큐브': 3 },
    카오스: { '메멘토 브론즈 에디셔널 큐브': 8, '메멘토 실버 큐브': 1 }
  },
  루시드: {
    이지: { '메멘토 브론즈 에디셔널 큐브': 3 },
    노멀: { '메멘토 브론즈 에디셔널 큐브': 5 },
    하드: { '메멘토 브론즈 에디셔널 큐브': 8, '메멘토 실버 큐브': 1 }
  },
  윌: {
    이지: { '메멘토 브론즈 에디셔널 큐브': 3 },
    노멀: { '메멘토 브론즈 에디셔널 큐브': 5 },
    하드: { '메멘토 브론즈 에디셔널 큐브': 8, '메멘토 실버 큐브': 1 }
  },
  더스크: {
    노멀: { '메멘토 브론즈 에디셔널 큐브': 5 },
    카오스: { '메멘토 브론즈 에디셔널 큐브': 8, '메멘토 실버 큐브': 1 }
  },
  듄켈: {
    노멀: { '메멘토 브론즈 에디셔널 큐브': 5 },
    하드: { '메멘토 브론즈 에디셔널 큐브': 8, '메멘토 실버 큐브': 1 }
  },
  '진 힐라': {
    노멀: { '메멘토 브론즈 에디셔널 큐브': 5 },
    하드: { '메멘토 브론즈 에디셔널 큐브': 8, '메멘토 실버 큐브': 1 }
  },
  '선택받은 세렌': {
    노멀: { '메멘토 브론즈 에디셔널 큐브': 5, '메멘토 실버 큐브': 2 },
    하드: { '메멘토 브론즈 에디셔널 큐브': 8, '메멘토 골드 큐브': 2 }
  },
  '감시자 칼로스': {
    이지: { '메멘토 브론즈 에디셔널 큐브': 8, '메멘토 골드 큐브': 2 },
    노멀: { '메멘토 골드 큐브': 3 }
  },
  '최초의 대적자': {
    이지: { '메멘토 브론즈 에디셔널 큐브': 8, '메멘토 골드 큐브': 2 },
    노멀: { '메멘토 골드 큐브': 3 }
  },
  카링: {
    이지: { '메멘토 브론즈 에디셔널 큐브': 8, '메멘토 골드 큐브': 2 },
    노멀: { '메멘토 골드 큐브': 3 }
  },
  벨로나: {
    이지: { '메멘토 골드 큐브': 2 }
  },
  '찬란한 흉성': {
    노멀: { '메멘토 골드 큐브': 3 }
  },
  '검은 마법사': {
    하드: { '메멘토 브론즈 에디셔널 큐브': 24, '메멘토 실버 큐브': 8 }
  }
}

export type BossRewardSummaryKind = 'drop' | 'material' | 'cube' | 'erion' | 'solErda'

export interface BossRewardSummaryItem {
  name: string
  kind: BossRewardSummaryKind
  image: string | null
  /** 지급 수량 (드롭은 확인된 것만) */
  count?: number
}

/**
 * 보스 보상 말풍선 목록: 주요 드롭 → 보스 고유 재료 → 메멘토 큐브 → 에리온의 조각 → 솔 에르다의 기운(가장 높은 단계 하나).
 * 드롭 말고는 수량표에 수량이 있는 보상만 넣는다 (0개는 빼기).
 * 보스·난이도 데이터가 없으면 빈 배열
 */
export function getBossRewardSummary(
  bossName: string,
  difficulty: Difficulty
): BossRewardSummaryItem[] {
  const drops = BOSS_DROPS_BY_DIFFICULTY[bossName]?.[difficulty] ?? []
  const others = BOSS_OTHER_REWARDS_BY_DIFFICULTY[bossName]?.[difficulty] ?? []
  const amounts = BOSS_REWARD_AMOUNTS[bossName]?.[difficulty] ?? {}
  const items: BossRewardSummaryItem[] = drops.map((name) => ({
    name,
    kind: 'drop',
    image: getDropImage(name) ?? getBossOtherRewardImage(name)
  }))
  const pushItem = (name: string, kind: BossRewardSummaryKind, count?: number): void => {
    items.push({ name, kind, image: getBossOtherRewardImage(name), count })
  }
  for (const reward of SEASON_BOSS_MAIN_REWARDS[bossName]?.[difficulty] ?? []) {
    pushItem(reward.name, 'drop', reward.count)
  }
  // 드롭 말고는 수량이 있는 보상만 (수량이 없으면 0개라 넣지 않는다)
  const counted = BOSS_UNIQUE_MATERIALS[bossName]
  if (counted?.fragment && amounts.fragment) {
    pushItem(counted.fragment, 'material', amounts.fragment)
  }
  if (counted && amounts.material) pushItem(counted.material, 'material', amounts.material)
  const cubeCounts = BOSS_MEMENTO_CUBES[bossName]?.[difficulty] ?? {}
  for (const cube of MEMENTO_CUBE_ORDER) {
    if (cubeCounts[cube]) pushItem(cube, 'cube', cubeCounts[cube])
  }
  if (amounts.erion) pushItem(ERION_FRAGMENT, 'erion', amounts.erion)
  if (amounts.solErda) {
    // 보상 그림에 있는 가장 높은 단계의 이름과 그림으로
    const solErda =
      [...SOL_ERDA_NAMES].reverse().find((name) => others.includes(name)) ?? '솔 에르다의 기운'
    pushItem(solErda, 'solErda', amounts.solErda)
  }
  return items
}
