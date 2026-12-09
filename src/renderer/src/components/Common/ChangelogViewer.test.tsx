import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import ChangelogViewer from './ChangelogViewer'

describe('ChangelogViewer', () => {
  it('로딩 중일 때는 로더와 안내 문구를 렌더링한다', () => {
    const html = renderToStaticMarkup(createElement(ChangelogViewer, { isLoading: true }))
    expect(html).toContain('업데이트 내역을 불러오는 중...')
  })

  it('내용이 없을 때는 안내 문구를 렌더링한다', () => {
    const html = renderToStaticMarkup(createElement(ChangelogViewer, { content: '' }))
    expect(html).toContain('상세 변경 내역을 불러오지 못했습니다.')
    expect(html).toContain('전체 변경 이력')
  })

  it('마크다운 카테고리 헤더(### 신규 기능, ### 버그 수정)를 배지로 렌더링한다', () => {
    const content = `### 신규 기능 및 개선\n- **캐릭터 정보**: 실시간 갱신\n\n### 버그 수정\n- **가계부**: 계산 오류 수정`
    const html = renderToStaticMarkup(createElement(ChangelogViewer, { content }))
    expect(html).toContain('신규 기능 및 개선')
    expect(html).toContain('버그 수정')
    expect(html).toContain('캐릭터 정보')
    expect(html).toContain('실시간 갱신')
    expect(html).toContain('가계부')
    expect(html).toContain('계산 오류 수정')
  })

  it('하위 리스트 항목과 인라인 코드를 올바르게 렌더링한다', () => {
    const content = `- 최상위 항목\n  - \`npm run test\` 실행\n  - 서브 설명`
    const html = renderToStaticMarkup(createElement(ChangelogViewer, { content }))
    expect(html).toContain('최상위 항목')
    expect(html).toContain('<code')
    expect(html).toContain('npm run test')
    expect(html).toContain('서브 설명')
  })
})
