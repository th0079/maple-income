import { describe, expect, it } from 'vitest'
import { DEFAULT_DISPLAY_NAME, resolveDisplayName } from './nickname'

describe('표시명 결정', () => {
  it('닉네임이 있으면 앞뒤 공백을 지운 닉네임을 쓴다', () => {
    expect(resolveDisplayName('  메이플  ', 'account@example.com')).toBe('메이플')
  })

  it('닉네임이 비었으면 로그인 계정 이메일의 @ 앞부분을 쓴다', () => {
    expect(resolveDisplayName('   ', 'account@example.com')).toBe('account')
  })

  it('닉네임도 로그인 계정도 없으면 기본 표시명을 쓴다', () => {
    expect(resolveDisplayName('', null)).toBe(DEFAULT_DISPLAY_NAME)
    expect(resolveDisplayName('')).toBe(DEFAULT_DISPLAY_NAME)
    expect(resolveDisplayName('', '@example.com')).toBe(DEFAULT_DISPLAY_NAME)
  })
})
