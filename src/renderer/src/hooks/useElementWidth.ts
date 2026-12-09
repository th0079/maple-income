import { useCallback, useEffect, useLayoutEffect, useState } from 'react'

/** 크기 조절이 멈춘 뒤 `resizing`을 해제하기까지 기다리는 시간 */
const RESIZE_SETTLE_MS = 200

/**
 * 요소의 가로폭(px)을 따라간다. 요소가 아직 없거나 측정 전이면 width는 0이다.
 * `resizing`은 폭이 바뀌는 동안 true라서, 폭에 따라 위치가 바뀌는 요소의 전환 애니메이션을 잠시 꺼 두는 데 쓴다.
 * 요소가 조건부로 나타날 수 있어 ref 객체 대신 콜백 ref(`ref`)를 돌려준다.
 */
export function useElementWidth<T extends HTMLElement>(): {
  ref: (element: T | null) => void
  width: number
  resizing: boolean
} {
  const [element, setElement] = useState<T | null>(null)
  const [width, setWidth] = useState(0)
  const [resizing, setResizing] = useState(false)
  const ref = useCallback((node: T | null) => setElement(node), [])

  // 첫 측정은 페인트 전에 끝내 폭이 0인 레이아웃이 잠깐 보이지 않게 한다
  useLayoutEffect(() => {
    if (element) setWidth(Math.floor(element.clientWidth))
  }, [element])

  useEffect(() => {
    if (!element || typeof ResizeObserver === 'undefined') return
    let lastWidth = Math.floor(element.clientWidth)
    let timer: ReturnType<typeof setTimeout> | undefined
    const observer = new ResizeObserver(() => {
      const next = Math.floor(element.clientWidth)
      if (next === lastWidth) return
      lastWidth = next
      setWidth(next)
      setResizing(true)
      clearTimeout(timer)
      timer = setTimeout(() => setResizing(false), RESIZE_SETTLE_MS)
    })
    observer.observe(element)
    return () => {
      observer.disconnect()
      clearTimeout(timer)
    }
  }, [element])

  return { ref, width, resizing }
}
