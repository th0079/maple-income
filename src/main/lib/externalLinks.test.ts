import { describe, expect, it } from 'vitest'
import { isAllowedInAppNavigation, isSafeExternalUrl } from './externalLinks'

describe('외부 링크', () => {
  it('https만 기본 브라우저로 연다', () => {
    expect(isSafeExternalUrl('https://maplestory.nexon.com/News')).toBe(true)
    expect(isSafeExternalUrl('http://example.com')).toBe(false)
    expect(isSafeExternalUrl('file:///C:/Windows/System32/calc.exe')).toBe(false)
    expect(isSafeExternalUrl('ms-settings:privacy')).toBe(false)
    expect(isSafeExternalUrl('not a url')).toBe(false)
  })

  it('앱 창 이동은 개발 서버 안이나 현재 화면 새로고침만 허용한다', () => {
    expect(isAllowedInAppNavigation('http://localhost:5173/#x', 'http://localhost:5173')).toBe(true)
    expect(isAllowedInAppNavigation('https://evil.example', 'http://localhost:5173')).toBe(false)
    expect(isAllowedInAppNavigation('file:///C:/app/index.html', undefined)).toBe(false)
    expect(
      isAllowedInAppNavigation('file:///C:/app/index.html', undefined, 'file:///C:/app/index.html')
    ).toBe(true)
    expect(
      isAllowedInAppNavigation(
        'file:///C:/Windows/System32/calc.exe',
        undefined,
        'file:///C:/app/index.html'
      )
    ).toBe(false)
  })
})
