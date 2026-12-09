import type { StoreApi } from 'zustand'

/**
 * 불러오는 동안 이 창에서 스토어를 바꿨는지 알아보는 표시.
 * 스토어가 바뀔 때마다 세대를 올리고, 불러온 값을 넣는 동안(apply)은 올리지 않는다.
 */
export interface LoadGuard {
  generation: () => number
  /** 불러온 값을 넣는다 (세대를 올리지 않는다) */
  apply: (fn: () => void) => void
}

export function createLoadGuard<T>(store: Pick<StoreApi<T>, 'subscribe'>): LoadGuard {
  let generation = 0
  let applying = false
  store.subscribe(() => {
    if (!applying) generation++
  })
  return {
    generation: () => generation,
    apply: (fn) => {
      applying = true
      try {
        fn()
      } finally {
        applying = false
      }
    }
  }
}

/**
 * 읽는 동안 이 창에서 스토어가 바뀌지 않은 읽기 결과를 돌려준다. 바뀌었으면 다시 읽는다 —
 * 바꾼 쪽의 저장 요청은 다시 읽기보다 먼저 Main에 도착하므로(IPC는 보낸 순서대로 처리) 다시 읽은 값에 들어 있다.
 * 처음 불러오기(isLoaded가 false)는 바로 돌려주고, 계속 바뀌면 null(읽은 값을 버린다)
 */
export async function readWithoutLocalChanges<R>(
  guard: LoadGuard,
  isLoaded: () => boolean,
  read: () => Promise<R>,
  maxAttempts = 3
): Promise<R | null> {
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    const generation = guard.generation()
    const result = await read()
    if (!isLoaded() || generation === guard.generation()) return result
  }
  return null
}
