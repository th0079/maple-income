const KOREAN_UNITS: { unit: string; value: number }[] = [
  { unit: '경', value: 1_0000_0000_0000_0000 },
  { unit: '조', value: 1_0000_0000_0000 },
  { unit: '억', value: 1_0000_0000 },
  { unit: '만', value: 1_0000 }
]

/** 메소 입력란에 허용되는 최대값 (9,999,999,999,999 = 9조 9999억 9999만 9999) */
export const MAX_MESO_AMOUNT = 9_999_999_999_999

/** 숫자 문자열(콤마 무관)을 0 ~ MAX_MESO_AMOUNT 범위로 파싱/제한한다 */
export function parseMesoInput(raw: string): number {
  const digits = raw.replace(/[^0-9]/g, '')
  if (!digits) return 0
  return Math.min(Number(digits), MAX_MESO_AMOUNT)
}

/** 숫자가 하나도 없으면(빈 입력) NaN, 있으면 parseMesoInput — 빈 입력을 0과 구분해야 하는 곳에서 쓴다 */
export function parseMesoInputOrNaN(raw: string): number {
  return raw.replace(/[^0-9]/g, '') ? parseMesoInput(raw) : NaN
}

/**
 * 입력값을 0 ~ MAX_MESO_AMOUNT 범위로 제한한 뒤 콤마 포맷 문자열로 반환한다 (빈 입력은 빈 문자열 유지).
 * OS 지역 형식(예: 독일어 1.234.567)을 따르지 않도록 항상 한국어 형식(쉼표)으로 쓴다
 */
export function formatMesoInput(raw: string): string {
  if (!raw.replace(/[^0-9]/g, '')) return ''
  return parseMesoInput(raw).toLocaleString('ko-KR')
}

/** 메소 + 솔 에르다 조각 환산액을 합산하되, 표시/저장 정밀도 손실을 막기 위해 상한을 둔다 */
export function convertToTotalMeso(
  meso: number,
  solErdaCount: number,
  solErdaPrice: number
): number {
  return Math.min(meso + solErdaCount * solErdaPrice, MAX_MESO_AMOUNT)
}

/** 숫자를 경/조/억/만 단위 한국어 표기로 변환한다 (예: 4444444444 -> "44억 4444만 4444") */
export function toKoreanAmount(value: number): string {
  const abs = Math.floor(Math.abs(value))
  if (abs === 0) return '0'

  const parts: string[] = []
  let rest = abs
  for (const { unit, value: unitValue } of KOREAN_UNITS) {
    const count = Math.floor(rest / unitValue)
    if (count > 0) {
      parts.push(`${count}${unit}`)
      rest %= unitValue
    }
  }
  if (rest > 0 || parts.length === 0) {
    parts.push(`${rest}`)
  }

  return (value < 0 ? '-' : '') + parts.join(' ')
}
