import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'

/** 이 거리(px) 이상 움직여야 드래그로 판정한다. 그 미만은 일반 클릭으로 처리 */
const DRAG_THRESHOLD_PX = 4

interface DragState {
  pointerId: number
  startX: number
  startScrollLeft: number
  moved: boolean
}

export interface DragScrollBindings<T extends HTMLElement> {
  ref: React.RefObject<T | null>
  /** 내용이 넘쳐 가로 스크롤이 가능한 상태 */
  canScroll: boolean
  isDragging: boolean
  /** 왼쪽/오른쪽에 가려진 내용이 있는지 (가장자리 페이드 표시용) */
  hasHiddenStart: boolean
  hasHiddenEnd: boolean
  handlers: {
    onPointerDown: (e: React.PointerEvent<T>) => void
    onPointerMove: (e: React.PointerEvent<T>) => void
    onPointerUp: (e: React.PointerEvent<T>) => void
    onPointerCancel: (e: React.PointerEvent<T>) => void
    onClickCapture: (e: React.MouseEvent<T>) => void
    onScroll: () => void
  }
}

/**
 * 가로로 넘치는 목록을 마우스 드래그로 좌우 스크롤할 수 있게 한다.
 * 세로 휠을 가로채지 않아 페이지 세로 스크롤을 방해하지 않으며, Shift+휠 또는 트랙패드로 가로 스크롤이 가능하다.
 * 내용이 넘칠 때만 동작하며, 드래그 직후의 클릭은 자식 요소로 전달되지 않도록 막는다.
 * @param contentKey 항목 수 등 내용이 바뀌면 넘침 여부를 다시 계산하기 위한 값
 */
export function useDragScroll<T extends HTMLElement>(contentKey?: unknown): DragScrollBindings<T> {
  const ref = useRef<T>(null)
  const dragRef = useRef<DragState | null>(null)
  const suppressClickRef = useRef(false)
  const [canScroll, setCanScroll] = useState(false)
  const [isDragging, setIsDragging] = useState(false)
  const [hasHiddenStart, setHasHiddenStart] = useState(false)
  const [hasHiddenEnd, setHasHiddenEnd] = useState(false)

  const measure = useCallback(() => {
    const el = ref.current
    if (!el) return
    const maxScroll = el.scrollWidth - el.clientWidth
    setCanScroll(maxScroll > 1)
    setHasHiddenStart(el.scrollLeft > 1)
    setHasHiddenEnd(el.scrollLeft < maxScroll - 1)
  }, [])

  useLayoutEffect(() => {
    measure()
  }, [measure, contentKey])

  // 목록이 비어 있다가 채워지면 요소가 새로 마운트되므로 contentKey 변경 시 다시 연결한다
  useEffect(() => {
    const el = ref.current
    if (!el || typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(measure)
    observer.observe(el)
    return () => observer.disconnect()
  }, [measure, contentKey])

  const endDrag = useCallback((e: React.PointerEvent<T>) => {
    const drag = dragRef.current
    if (!drag || drag.pointerId !== e.pointerId) return
    dragRef.current = null
    if (!drag.moved) return

    setIsDragging(false)
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId)
    }
    // 드래그 직후 발생하는 click만 막고, click이 발생하지 않은 경우에도 다음 클릭은 정상 동작하도록 해제
    suppressClickRef.current = true
    setTimeout(() => {
      suppressClickRef.current = false
    }, 0)
  }, [])

  const handlers: DragScrollBindings<T>['handlers'] = {
    onPointerDown: (e) => {
      if (!canScroll || e.pointerType !== 'mouse' || e.button !== 0) return
      dragRef.current = {
        pointerId: e.pointerId,
        startX: e.clientX,
        startScrollLeft: e.currentTarget.scrollLeft,
        moved: false
      }
    },
    onPointerMove: (e) => {
      const drag = dragRef.current
      if (!drag || drag.pointerId !== e.pointerId) return
      const dx = e.clientX - drag.startX
      if (!drag.moved) {
        if (Math.abs(dx) < DRAG_THRESHOLD_PX) return
        drag.moved = true
        setIsDragging(true)
        e.currentTarget.setPointerCapture(e.pointerId)
      }
      e.currentTarget.scrollLeft = drag.startScrollLeft - dx
    },
    onPointerUp: endDrag,
    onPointerCancel: endDrag,
    onClickCapture: (e) => {
      if (!suppressClickRef.current) return
      suppressClickRef.current = false
      e.preventDefault()
      e.stopPropagation()
    },
    onScroll: measure
  }

  return { ref, canScroll, isDragging, hasHiddenStart, hasHiddenEnd, handlers }
}
