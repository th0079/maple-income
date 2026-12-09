import { useEffect, useState } from 'react'

export interface RefreshSpin {
  /** 화살표가 도는 중 — 버튼도 이 동안 비활성화한다 */
  spinning: boolean
  onAnimationIteration: () => void
}

/**
 * 조회·새로고침 버튼의 회전 상태. loading이 켜지면 돌기 시작하고, 꺼지면 돌던 바퀴를 마저 돈 뒤 멈춘다 —
 * 조회가 금방 끝나도 한 바퀴는 돈다. 버튼은 `disabled={spin.spinning}`으로 누른 뒤 한 바퀴가 끝날 때까지 비활성화한다
 */
export function useRefreshSpin(loading: boolean): RefreshSpin {
  const [spinning, setSpinning] = useState(false)
  useEffect(() => {
    if (loading) setSpinning(true)
  }, [loading])
  return {
    spinning,
    onAnimationIteration: () => {
      if (!loading) setSpinning(false)
    }
  }
}
