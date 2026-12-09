import { describe, expect, it } from 'vitest'

/**
 * 오류 원문(`error.message`)을 화면 문구로 바로 쓰지 않는다 (오류 문구 규칙 — userErrorMessage를 쓴다).
 * 개발자 모드 전용 화면(DevAdmin)과 문구를 만드는 함수 자체는 뺀다
 */
const sources = import.meta.glob(
  [
    '../**/*.{ts,tsx}',
    '!../**/*.test.ts',
    '!../utils/ipcErrorMessage.ts',
    '!../components/DevAdmin/**'
  ],
  { query: '?raw', import: 'default', eager: true }
) as Record<string, string>

const RAW_MESSAGE_PATTERNS = [
  // x instanceof Error ? x.message : '…'
  /(\w+) instanceof Error \? \1\.message/,
  // (err as Error).message · (err as Error)?.message
  /\(\w+ as Error\)\??\.message/,
  // err?.message ?? '…'
  /\berr\??\.message \?\?/
]

describe('오류 원문 직접 사용 금지', () => {
  it('화면 코드에서 오류 원문을 그대로 쓰지 않는다', () => {
    expect(Object.keys(sources).length).toBeGreaterThan(50)
    const offenders = Object.entries(sources).flatMap(([file, text]) =>
      text
        .split('\n')
        .map((line, index) => ({ file, line: index + 1, text: line.trim() }))
        .filter(({ text: line }) => RAW_MESSAGE_PATTERNS.some((pattern) => pattern.test(line)))
        .map(({ file: name, line, text: code }) => `${name}:${line} ${code}`)
    )
    expect(offenders).toEqual([])
  })
})
