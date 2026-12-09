import { describe, expect, it } from 'vitest'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { ResetNoticeView } from './ResetNoticeBanner'
import { buildResetNotice } from '../../utils/resetNotice'

const nowMs = new Date('2026-12-01T00:00:05+09:00').getTime()
const noop = (): void => undefined

describe('ResetNoticeView', () => {
  it('일간 알림에는 [숙제 보기]가 있다', () => {
    const html = renderToStaticMarkup(
      createElement(ResetNoticeView, {
        notice: buildResetNotice('daily', nowMs),
        onOpen: noop,
        onDismiss: noop
      })
    )
    expect(html).toContain('일간 초기화')
    expect(html).toContain('숙제 보기')
  })

  it('월간 알림에는 닫기만 있다', () => {
    const html = renderToStaticMarkup(
      createElement(ResetNoticeView, {
        notice: buildResetNotice('monthly', nowMs),
        onDismiss: noop
      })
    )
    expect(html).toContain('월간 초기화')
    expect(html).not.toContain('숙제 보기')
    expect(html).not.toContain('보스 보기')
    expect(html.match(/<button/g)).toHaveLength(1)
  })
})
