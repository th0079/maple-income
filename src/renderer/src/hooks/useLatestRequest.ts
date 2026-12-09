import { useMemo, useRef } from 'react'

export interface LatestRequest {
  /** 새 요청을 시작하고 번호를 돌려준다 (그 전 요청은 낡은 것이 된다) */
  begin: () => number
  /** 이 번호가 아직 가장 최근 요청인지 — 아니면 결과를 버린다 */
  isLatest: (id: number) => boolean
  /** 진행 중인 요청을 낡은 것으로 만든다 (창을 닫거나 초기화할 때) */
  cancel: () => void
}

/**
 * 비동기 요청 중 가장 최근 것의 결과만 반영한다.
 * 스샷 인식 중에 창을 닫았다 다시 열면, 닫기 전 스샷의 결과가 새 창에 들어오지 않게 막는다
 */
export function useLatestRequest(): LatestRequest {
  const latestRef = useRef(0)
  return useMemo(
    () => ({
      begin: () => ++latestRef.current,
      isLatest: (id: number) => id === latestRef.current,
      cancel: () => {
        latestRef.current += 1
      }
    }),
    []
  )
}
