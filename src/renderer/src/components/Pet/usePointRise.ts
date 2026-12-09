import { useEffect, useRef, useState } from 'react'

/** 비교 기준: 직전 환산 포인트와 그때의 1억당 포인트 시세 */
export interface PointRiseBaseline {
  value: number
  rate: number
}

/** 환산 포인트가 오른 만큼 (오르지 않았거나, 시세를 바꿔서 달라졌거나, 처음이면 0) */
export function detectPointRise(prev: PointRiseBaseline | null, next: PointRiseBaseline): number {
  if (!prev || next.rate <= 0 || prev.rate !== next.rate) return 0
  return next.value > prev.value ? next.value - prev.value : 0
}

export interface PointRise {
  /** 오를 때마다 1씩 커진다 (같은 양이 연달아 올라도 반응하게) */
  id: number
  amount: number
}

/** 화면을 연 직후 데이터를 불러오며 오르는 것은 반응하지 않는다 */
const WARMUP_MS = 1500

/**
 * 메이플포인트 환산이 오르면(보스 클리어·수입 기록 등) 오른 양을 알려 준다.
 * 화면을 연 직후 불러오는 동안이나 시세를 바꿔서 달라진 것은 무시한다
 */
export function usePointRise(value: number, rate: number): PointRise | null {
  const [rise, setRise] = useState<PointRise | null>(null)
  const baselineRef = useRef<PointRiseBaseline | null>(null)
  const mountedAtRef = useRef(0)

  useEffect(() => {
    mountedAtRef.current = performance.now()
  }, [])

  useEffect(() => {
    const next = { value, rate }
    const amount = detectPointRise(baselineRef.current, next)
    baselineRef.current = next
    if (amount > 0 && performance.now() - mountedAtRef.current >= WARMUP_MS) {
      setRise((prev) => ({ id: (prev?.id ?? 0) + 1, amount }))
    }
  }, [value, rate])

  return rise
}
