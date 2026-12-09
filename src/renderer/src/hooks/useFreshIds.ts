import { useEffect, useLayoutEffect, useRef, useState } from 'react'

/** 새로 생긴 줄을 표시해 두는 시간 (등장 애니메이션보다 넉넉히) */
const FRESH_HOLD_MS = 1200
const EMPTY: ReadonlySet<string> = new Set()

/**
 * 이전에 본 id 목록과 비교해 이번에 새로 생긴 id만 돌려준다 (순수 로직, useFreshIds가 쓴다).
 * previous가 없으면(처음 그림) 아무것도 새것이 아니다
 */
export function findAddedIds(
  previous: ReadonlySet<string> | null,
  current: readonly string[]
): string[] {
  if (!previous) return []
  return current.filter((id) => !previous.has(id))
}

/**
 * 목록에 새로 추가된 줄의 id를 잠깐 돌려준다 (그 줄만 등장 애니메이션을 준다).
 * 처음 그릴 때 있던 줄, resetKey(보는 기간·탭·거르기 등)가 바뀐 직후 나타난 줄은 새것으로 보지 않는다.
 * 화면에 그리기 전에 판단해(useLayoutEffect) 새 줄이 한 번 그려졌다가 다시 튀어나오지 않게 한다
 */
export function useFreshIds(ids: readonly string[], resetKey: string): ReadonlySet<string> {
  const [fresh, setFresh] = useState<ReadonlySet<string>>(EMPTY)
  const seenRef = useRef<{ key: string; ids: Set<string> } | null>(null)
  const timersRef = useRef<ReturnType<typeof setTimeout>[]>([])
  const idsKey = ids.join('\n')

  useLayoutEffect(() => {
    const current = idsKey ? idsKey.split('\n') : []
    const seen = seenRef.current
    const sameList = seen !== null && seen.key === resetKey
    const added = findAddedIds(sameList ? seen.ids : null, current)
    seenRef.current = {
      key: resetKey,
      ids: new Set([...(sameList ? seen.ids : []), ...current])
    }
    if (added.length === 0) return
    setFresh((prev) => new Set([...prev, ...added]))
    // 다음 변경에서 타이머가 취소되지 않게 따로 모아 두고, 사라질 때만 정리한다
    timersRef.current.push(
      setTimeout(() => {
        setFresh((prev) => {
          const next = new Set(prev)
          for (const id of added) next.delete(id)
          return next
        })
      }, FRESH_HOLD_MS)
    )
  }, [idsKey, resetKey])

  useEffect(
    () => () => {
      for (const timer of timersRef.current) clearTimeout(timer)
    },
    []
  )

  return fresh
}
