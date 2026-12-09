import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import ChangelogModal from './ChangelogModal'

describe('ChangelogModal', () => {
  it('isOpen이 false이면 렌더링되지 않는다', () => {
    const html = renderToStaticMarkup(
      createElement(ChangelogModal, {
        isOpen: false,
        onClose: () => {}
      })
    )
    expect(html).toBe('')
  })

  it('isOpen이 true이면 헤더, 검색창, 닫기 버튼 및 버전 목차 영역을 렌더링한다', () => {
    const html = renderToStaticMarkup(
      createElement(ChangelogModal, {
        isOpen: true,
        onClose: () => {}
      })
    )

    expect(html).toContain('전체 패치내역')
    expect(html).toContain('버전 또는 변경 내용 검색...')
    expect(html).toContain('버전 목차')
    expect(html).toContain('닫기')
  })
})
