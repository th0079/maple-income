/**
 * 글자 토큰 — 기존 화면이 쓰는 글자 크기·굵기를 그대로 모은 규격.
 *
 * 12px(text-xs) 아래는 Tailwind 기본 크기가 없어 임의 값 클래스로 쓴다.
 * 2026-10 renderer 전수 조사: text-xs 426 · text-sm 294 · text-[11px] 191 · text-[10px] 168 ·
 * text-[9px] 40 · text-base 34 · text-[13px] 9 · text-[8px] 8 · text-[8.5px] 2
 *
 * Tailwind는 소스에 "완성된 클래스 문자열"이 있어야 CSS를 만든다. 키 조합으로 클래스를 만들지 말 것.
 */

/** 글자 크기 (실제 px 이름). 임의 값 클래스는 font-size만 바꾸고 줄 높이는 부모를 따른다 */
export const FONT_SIZE = {
  /** 파티 인원·월간/시즌 꼬리표 */
  '8px': 'text-[8px]',
  /** 난이도 꼬리표 */
  '8.5px': 'text-[8.5px]',
  '9px': 'text-[9px]',
  /** 보스 주기 캡슐, 보조 금액 */
  '10px': 'text-[10px]',
  /** 요약 칩, 집계 뱃지, 보조 설명 */
  '11px': 'text-[11px]',
  /** 툴바 버튼, 강화 기록 칩 */
  '12px': 'text-xs',
  /** 드롭 상단 바 합계 칩 */
  '13px': 'text-[13px]',
  /** 모달 푸터 버튼, 탭 */
  '14px': 'text-sm',
  /** 컴팩트 페이지 제목 */
  '16px': 'text-base',
  /** 페이지 제목 */
  '20px': 'text-xl'
} as const

export type FontSizeToken = keyof typeof FONT_SIZE

/** 글자 굵기. 버튼 기본은 semibold(명시 굵기 중 가장 많이 쓰임), 꼬리표는 bold~black */
export const FONT_WEIGHT = {
  normal: 'font-normal',
  medium: 'font-medium',
  semibold: 'font-semibold',
  bold: 'font-bold',
  extrabold: 'font-extrabold',
  black: 'font-black'
} as const

export type FontWeightToken = keyof typeof FONT_WEIGHT

/** 금액·횟수처럼 자릿수가 바뀌는 숫자는 고정폭 숫자로 흔들림을 막는다 */
export const NUMERIC = 'tabular-nums'
