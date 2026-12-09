import auctionBuyExample from '../../assets/ocr-examples/auction-buy.png'
import auctionHistoryExample from '../../assets/ocr-examples/auction-history.png'
import auctionSellExample from '../../assets/ocr-examples/auction-sell.png'
import battleStatsExample from '../../assets/ocr-examples/battle-stats.png'
import dropPriceCompactExample from '../../assets/ocr-examples/drop-price-compact.png'
import dropPriceFullExample from '../../assets/ocr-examples/drop-price-full.png'
import erdaMiniExample from '../../assets/ocr-examples/erda-mini.png'
import erdaPriceCompactExample from '../../assets/ocr-examples/erda-price-compact.png'
import erdaPriceFullExample from '../../assets/ocr-examples/erda-price-full.png'
import hexaMaterialExample from '../../assets/ocr-examples/hexa-material.jpg'
import mesoExample from '../../assets/ocr-examples/meso.png'

export type OcrExamplePreset =
  | 'auction'
  | 'ledger'
  | 'battle'
  | 'hunting'
  | 'dropPrice'
  | 'dropCustom'
  | 'erdaPrice'

export interface OcrExampleItem {
  src: string
  label: string
  wide?: boolean
}

const EXAMPLES_BY_PRESET: Record<OcrExamplePreset, OcrExampleItem[]> = {
  auction: [
    { src: auctionSellExample, label: '판매 · 대금 수령', wide: true },
    { src: auctionHistoryExample, label: '거래 기록', wide: true }
  ],
  ledger: [
    { src: auctionSellExample, label: '판매 · 대금 수령', wide: true },
    { src: auctionBuyExample, label: '구매 · 물품 수령', wide: true },
    { src: auctionHistoryExample, label: '거래 기록 (구매 · 판매 완료)', wide: true }
  ],
  battle: [{ src: battleStatsExample, label: '전투 분석' }],
  hunting: [
    { src: mesoExample, label: '보유 메소' },
    { src: hexaMaterialExample, label: '6차 보유 재료' },
    { src: erdaMiniExample, label: '솔 에르다 미니 창' }
  ],
  dropPrice: [
    { src: dropPriceFullExample, label: '경매장 전체 줄', wide: true },
    { src: dropPriceCompactExample, label: '아이템 · 금액 영역', wide: true }
  ],
  dropCustom: [
    { src: dropPriceFullExample, label: '경매장 전체 줄', wide: true },
    { src: dropPriceCompactExample, label: '아이템 · 금액 영역', wide: true }
  ],
  erdaPrice: [
    { src: erdaPriceFullExample, label: '경매장 전체 줄', wide: true },
    { src: erdaPriceCompactExample, label: '아이템 · 개당 금액 영역', wide: true }
  ]
}

export function getOcrExamples(preset: OcrExamplePreset): OcrExampleItem[] {
  return EXAMPLES_BY_PRESET[preset]
}

const AUCTION_CAPTURE_NOTICES: readonly string[] = [
  '거래 줄만 좌우 끝(아이콘 ~ 수령 버튼)에 맞춰 캡처',
  '마우스 커서·툴팁이 글자를 가리지 않게 캡처',
  '채운 뒤 항목·금액 확인 필요'
]

/** 드롭 아이템 경매장 정산 스샷 (여러 줄 한 번에 수익 등록) */
const DROP_AUCTION_NOTICES: readonly string[] = [
  ...AUCTION_CAPTURE_NOTICES,
  '여러 줄은 체크 후 [선택한 N건 수익 등록]으로 한 번에 등록',
  '한 번에 등록 시 파티는 창 아래에서 선택, 분배 배율·수수료는 입력란 값 적용',
  '파티가 다른 줄은 파티를 바꿔 나눠서 등록',
  '수량 2개 이상인 줄은 개당 가격으로 수량만큼 등록',
  '지난 날짜는 그날 23:59로 기록'
]

/** 가계부 경매장 정산·거래 기록 스샷 (여러 줄 한 번에 추가) */
const LEDGER_AUCTION_NOTICES: readonly string[] = [
  ...AUCTION_CAPTURE_NOTICES,
  '여러 줄은 체크 후 [선택한 N건 추가]로 한 번에 추가',
  '한 번에 추가 시 캐릭터는 창 아래에서 선택, 수수료는 입력란 값 적용',
  '캐릭터가 다른 줄은 캐릭터를 바꿔 나눠서 추가',
  '지난 날짜는 그날 23:59로 기록'
]

const PRICE_NOTICES: readonly string[] = [
  '아이템 이름과 금액이 보이게 캡처',
  '마우스 커서·툴팁이 글자를 가리지 않게 캡처',
  '반영 후 시세 확인 필요'
]

/** 드롭 아이템 시세 스샷 (강화한 장비 가격은 시세가 아니다) */
const DROP_PRICE_NOTICES: readonly string[] = [
  PRICE_NOTICES[0],
  '노작 아이템 시세로 캡처',
  ...PRICE_NOTICES.slice(1),
  '여러 줄은 체크한 줄만 반영',
  '같은 아이템은 한 줄만 선택'
]

/** 아이템 직접 등록 스샷 (이름·시세를 입력란에 채운다) */
const DROP_CUSTOM_NOTICES: readonly string[] = [
  PRICE_NOTICES[0],
  '노작 아이템 시세로 캡처',
  PRICE_NOTICES[1],
  '채운 뒤 이름·시세 확인 필요'
]

const STATUS_NOTICES: readonly string[] = [
  '해당 창·수치 영역만 여백 없이 캡처',
  '마우스 커서·툴팁이 숫자를 가리지 않게 캡처',
  '채운 뒤 수치 확인 필요'
]

export function getOcrNotices(preset: OcrExamplePreset): readonly string[] {
  if (preset === 'auction') return DROP_AUCTION_NOTICES
  if (preset === 'ledger') return LEDGER_AUCTION_NOTICES
  if (preset === 'dropPrice') return DROP_PRICE_NOTICES
  if (preset === 'dropCustom') return DROP_CUSTOM_NOTICES
  if (preset === 'erdaPrice') return PRICE_NOTICES
  return STATUS_NOTICES
}
