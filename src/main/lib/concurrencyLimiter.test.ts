import { describe, expect, it } from 'vitest'
import { createConcurrencyLimiter } from './concurrencyLimiter'

describe('createConcurrencyLimiter', () => {
  it('끝난 자리를 기다리던 작업에 넘겨, 새로 온 작업이 끼어들어도 최대 동시 수를 넘지 않는다', async () => {
    const limit = createConcurrencyLimiter(4)
    let running = 0
    let peak = 0
    const releases: Array<() => void> = []
    const task = (): Promise<void> =>
      limit(async () => {
        running += 1
        peak = Math.max(peak, running)
        await new Promise<void>((resolve) => releases.push(resolve))
        running -= 1
      })

    const all = Array.from({ length: 6 }, task)
    await Promise.resolve()
    expect(running).toBe(4)

    // 하나가 끝나는 순간 새 작업이 들어와도 5개가 되지 않는다
    releases.shift()?.()
    all.push(task())
    for (let i = 0; i < 10; i++) await Promise.resolve()
    expect(running).toBeLessThanOrEqual(4)

    while (releases.length > 0 || running > 0) {
      releases.shift()?.()
      for (let i = 0; i < 5; i++) await Promise.resolve()
    }
    await Promise.all(all)
    expect(peak).toBe(4)
  })

  it('작업이 실패해도 자리를 돌려준다', async () => {
    const limit = createConcurrencyLimiter(1)
    await expect(limit(() => Promise.reject(new Error('x')))).rejects.toThrow('x')
    await expect(limit(async () => 'ok')).resolves.toBe('ok')
  })
})
