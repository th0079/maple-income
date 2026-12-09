import { describe, expect, it } from 'vitest'
import { isSundayMapleTitle } from './eventNotice'

describe('isSundayMapleTitle', () => {
  it('띄어쓰기와 앞뒤 말을 가리지 않는다', () => {
    expect(isSundayMapleTitle('썬데이 메이플')).toBe(true)
    expect(isSundayMapleTitle('스페셜 썬데이메이플')).toBe(true)
    expect(isSundayMapleTitle('메이플 썬데이 이벤트')).toBe(false)
  })
})
