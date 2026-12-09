// 결정 수익 계산은 Main과 같은 공용 함수를 쓴다
export { calcCrystalIncome } from '@shared/incomeCalculator'

/** 메소 값을 한국어 단위(경, 조, 억, 만)로 포맷 (음수 지원) */
export function formatMeso(value: number): string {
  const sign = value < 0 ? '-' : ''
  const abs = Math.abs(value)

  // 1경 이상 (예: 2경, 2경 2,336조) — 조 단위(소수 2자리)로 반올림한 값을 기준으로 해
  // 9,999.995조 이상은 1경으로 올리고, 조 아래는 조 표기처럼 버린다
  const joRounded = Math.round(abs / 1_0000_0000_00) / 100
  if (joRounded >= 1_0000) {
    const gyeong = Math.floor(joRounded / 1_0000)
    const restJo = Math.floor(joRounded % 1_0000)
    return restJo > 0
      ? `${sign}${gyeong.toLocaleString()}경 ${restJo.toLocaleString()}조`
      : `${sign}${gyeong.toLocaleString()}경`
  }

  // 억 단위(소수 2자리)로 반올림한 값을 기준으로 단위를 결정한다.
  // 9,999.999…억이 10,000억으로 반올림되는 구간을 1조로 올려 표기하기 위함.
  const okRounded = Math.round(abs / 1_0000_00) / 100

  // 1조 이상 (예: 6조, 6조 5,000억)
  if (okRounded >= 1_0000) {
    const jo = Math.floor(okRounded / 1_0000)
    const restOk = Math.floor(okRounded % 1_0000)
    if (restOk > 0) {
      return `${sign}${jo}조 ${restOk.toLocaleString()}억`
    }
    return `${sign}${jo}조`
  }

  // 1억 이상 (예: 1억, 1.5억, 6,000억)
  if (abs >= 1_0000_0000) {
    const ok = (abs / 1_0000_0000).toFixed(2)
    const formatted = ok.replace(/\.?0+$/, '')
    const parts = formatted.split('.')
    const intPart = Number(parts[0]).toLocaleString()
    const decPart = parts[1] ? `.${parts[1]}` : ''
    return `${sign}${intPart}${decPart}억`
  }

  // 1만 이상 (예: 5,000만)
  if (abs >= 1_0000) {
    const man = Math.floor(abs / 1_0000)
    return `${sign}${man.toLocaleString()}만`
  }

  return `${sign}${abs.toLocaleString()}`
}

/** 원본 메소 값을 쉼표 포맷 */
export function formatMesoFull(value: number): string {
  return value.toLocaleString() + ' 메소'
}
