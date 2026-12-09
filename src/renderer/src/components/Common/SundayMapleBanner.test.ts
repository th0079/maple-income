import '../../test/fakeWindow'
import { Children, createElement, isValidElement, type ReactElement, type ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import type { EventNotice } from '@shared/types'
import { SundayMapleNoticeView } from './SundayMapleBanner'
import TopBannerStack from './TopBannerStack'

const notice: EventNotice = {
  noticeId: 1420,
  title: '썬데이 메이플',
  url: 'https://maplestory.nexon.com/News/Event/1420',
  postedAt: '2026-11-27T00:59:00.000Z',
  eventStart: '2026-11-28T15:00:00.000Z',
  eventEnd: '2026-11-29T14:59:00.000Z'
}

describe('썬데이 메이플 상단 공지', () => {
  it('제목·날짜와 [공지 보기] 링크를 햇살 배너로 보여 준다', () => {
    const html = renderToStaticMarkup(
      createElement(SundayMapleNoticeView, {
        notice,
        nowMs: new Date('2026-11-27T12:00:00+09:00').getTime(),
        onDismiss: () => {}
      })
    )
    expect(html).toContain('썬데이 메이플')
    expect(html).toContain('11/29(일)')
    expect(html).toContain('sunday-maple-sun')
    expect(html).not.toContain('Data based on NEXON Open API')
    expect(html).toContain('href="https://maplestory.nexon.com/News/Event/1420"')
    expect(html).toContain('target="_blank"')
    expect(html).toContain('공지 보기')
  })

  it('[공지 보기]를 클릭하면 배너 닫기 콜백을 호출한다', () => {
    const findAnchor = (
      tree: ReactElement<{ children?: ReactNode }>
    ): ReactElement<{ onClick?: () => void }> | undefined =>
      Children.toArray(tree.props.children).find(
        (child): child is ReactElement<{ onClick?: () => void }> =>
          isValidElement(child) && child.type === 'a'
      )

    const onDismiss = vi.fn()
    const defaultTree = SundayMapleNoticeView({
      notice,
      nowMs: new Date('2026-11-27T12:00:00+09:00').getTime(),
      onDismiss
    })
    findAnchor(defaultTree)?.props.onClick?.()
    expect(onDismiss).toHaveBeenCalledTimes(1)

    const onOpen = vi.fn()
    const customTree = SundayMapleNoticeView({
      notice,
      nowMs: new Date('2026-11-27T12:00:00+09:00').getTime(),
      onOpen,
      onDismiss
    })
    findAnchor(customTree)?.props.onClick?.()
    expect(onOpen).toHaveBeenCalledTimes(1)
    expect(onDismiss).toHaveBeenCalledTimes(1)
  })

  it('상단 알림 자리는 다른 안내가 있으면 아래로 내린다', () => {
    const render = (lowered: boolean): string =>
      renderToStaticMarkup(createElement(TopBannerStack, { lowered }, 'x'))
    expect(render(true)).toContain('top-[calc(var(--title-bar-height)_+_3.5rem)]')
    expect(render(false)).toContain('top-[calc(var(--title-bar-height)_+_0.75rem)]')
  })
})
