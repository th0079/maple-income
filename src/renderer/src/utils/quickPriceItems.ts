/**
 * 드롭 아이템 페이지 `시세 빠른 등록` 카드의 아이템 목록 (DropItemSettings 카드와 가계부 드롭 아이템 구매 팝업이 함께 쓴다).
 * 이름은 드롭 아이템 목록에 등록할 이름 그대로다
 */

export const DARK_ACCESSORY_ITEMS: { name: string; slot: string }[] = [
  { name: '루즈 컨트롤 머신 마크', slot: '얼굴장식' },
  { name: '마력이 깃든 안대', slot: '눈장식' },
  { name: '컴플리트 언더컨트롤', slot: '기계 심장' },
  { name: '몽환의 벨트', slot: '벨트' },
  { name: '고통의 근원', slot: '펜던트' },
  { name: '커맨더 포스 이어링', slot: '귀고리' },
  { name: '거대한 공포', slot: '반지' },
  { name: '창세의 뱃지', slot: '뱃지' },
  { name: '저주받은 마도서', slot: '포켓' },
  { name: '미트라의 분노', slot: '엠블렘' }
]

export const BRIGHT_ACCESSORY_ITEMS: { name: string; slot: string }[] = [
  { name: '근원의 속삭임', slot: '반지' },
  { name: '황홀한 악몽', slot: '반지' },
  { name: '죽음의 맹세', slot: '펜던트' },
  { name: '불멸의 유산', slot: '훈장' },
  { name: '오만의 원죄', slot: '얼굴장식' },
  { name: '굶주리는 핏빛 원혼', slot: '눈장식' }
]

export const WHETSTONE_ITEMS: { name: string; desc: string }[] = [
  { name: '생명의 연마석', desc: '칼로스/대적자/카링/흉성 드롭' },
  { name: '신념의 연마석', desc: '림보/발드릭스/유피테르 드롭' }
]

export const SOUL_ETHER_ITEMS: { name: string; desc: string }[] = [
  { name: '1단계 소울 에테르', desc: '최초의 대적자/카링 드롭' },
  { name: '2단계 소울 에테르', desc: '벨로나/찬란한 흉성 드롭' },
  { name: '3단계 소울 에테르', desc: '림보/발드릭스 드롭' },
  { name: '4단계 소울 에테르', desc: '유피테르 드롭' }
]

export const SKILL_RING_ITEMS: { name: string; desc: string }[] = [
  { name: '리스트레인트 링 Lv4', desc: '반지' },
  { name: '컨티뉴어스 링 Lv4', desc: '반지' }
]

export const EXCEPTIONAL_HAMMER_ITEMS: { name: string; desc: string }[] = [
  { name: '익셉셔널 해머 (얼굴장식)', desc: '선택받은 세렌 드롭' },
  { name: '익셉셔널 해머 (눈장식)', desc: '칼로스 드롭' },
  { name: '익셉셔널 해머 (벨트)', desc: '검은 마법사 드롭' },
  { name: '익셉셔널 해머 (훈장)', desc: '최초의 대적자 드롭' },
  { name: '익셉셔널 해머 (귀고리)', desc: '카링 드롭' },
  { name: '익셉셔널 해머 (포켓)', desc: '림보 드롭' },
  { name: '익셉셔널 해머 (펜던트)', desc: '발드릭스 드롭' }
]

export const ETERNEL_ARMOR_ITEMS: { name: string; desc: string }[] = [
  { name: '에테르넬 모자/상의/하의/견장 상자', desc: '모자·상의·하의·견장 중 선택' },
  { name: '에테르넬 장갑/신발/망토 상자', desc: '장갑·신발·망토 중 선택' }
]

/** 시세 빠른 등록 카드에 있는 모든 아이템 이름 (카드 순서) */
export const QUICK_PRICE_ITEM_NAMES: readonly string[] = [
  ...DARK_ACCESSORY_ITEMS,
  ...BRIGHT_ACCESSORY_ITEMS,
  ...WHETSTONE_ITEMS,
  ...SOUL_ETHER_ITEMS,
  ...SKILL_RING_ITEMS,
  ...EXCEPTIONAL_HAMMER_ITEMS,
  ...ETERNEL_ARMOR_ITEMS
].map((item) => item.name)
