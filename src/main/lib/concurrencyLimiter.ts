/**
 * 동시에 돌리는 작업 수를 max개로 묶는다. 자리가 없으면 기다리고, 끝난 작업은 기다리던 작업에 자리를 바로
 * 넘긴다 — 깨어난 쪽이 자리를 다시 세지 않아, 그 사이 새로 온 작업이 먼저 자리를 차지해 max를 넘는 일이 없다
 */
export function createConcurrencyLimiter(max: number): <T>(task: () => Promise<T>) => Promise<T> {
  let active = 0
  const waiting: Array<() => void> = []

  return async <T>(task: () => Promise<T>): Promise<T> => {
    if (active >= max) {
      // 반납하는 작업이 active를 줄이지 않고 자리를 그대로 넘겨준다
      await new Promise<void>((resolve) => waiting.push(resolve))
    } else {
      active += 1
    }
    try {
      return await task()
    } finally {
      const next = waiting.shift()
      if (next) next()
      else active -= 1
    }
  }
}
