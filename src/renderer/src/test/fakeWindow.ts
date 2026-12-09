/**
 * 스토어 단위 테스트용 가짜 window.
 * preload 브리지(window.api 등)와 localStorage를 메모리로 바꾼다. 스토어 모듈보다 먼저 import해야 한다
 * (services/bridge.ts가 모듈을 불러올 때 window.api를 읽는다).
 * 가상 시간은 localStorage의 msi.virtualNowIso로 정한다 (resetTracker.getNow가 읽는다).
 */

type Handler = (...args: unknown[]) => unknown

const handlers = new Map<string, Handler>()
const memory = new Map<string, string>()

/** 브리지 호출 기록 (메서드 이름과 인자) */
export const apiCalls: Array<{ method: string; args: unknown[] }> = []

/** 브리지 메서드의 응답을 정한다. 정하지 않은 메서드는 undefined로 끝난다 */
export function stubApi(method: string, handler: Handler): void {
  handlers.set(method, handler)
}

export function setVirtualNow(iso: string | null): void {
  if (iso) memory.set('msi.virtualNowIso', iso)
  else memory.delete('msi.virtualNowIso')
}

export function resetFakeWindow(): void {
  handlers.clear()
  memory.clear()
  apiCalls.length = 0
}

const localStorageStub = {
  getItem: (key: string): string | null => memory.get(key) ?? null,
  setItem: (key: string, value: string): void => void memory.set(key, String(value)),
  removeItem: (key: string): void => void memory.delete(key)
}

const api = new Proxy(
  {},
  {
    get:
      (_target, key) =>
      async (...args: unknown[]): Promise<unknown> => {
        const method = String(key)
        apiCalls.push({ method, args })
        const handler = handlers.get(method)
        return handler ? handler(...args) : undefined
      }
  }
)

Object.assign(globalThis as unknown as Record<string, unknown>, {
  localStorage: localStorageStub,
  window: {
    api,
    localStorage: localStorageStub,
    addEventListener: () => {},
    removeEventListener: () => {},
    dispatchEvent: () => true
  }
})
