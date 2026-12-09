import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import ProgramInfoModal from './ProgramInfoModal'

describe('ProgramInfoModal', () => {
  it('팬메이드 안내, 넥슨 API 이용, 데이터 출처, 데이터 저장 방식 및 법적 고지 내용을 렌더링한다', () => {
    const html = renderToStaticMarkup(
      createElement(ProgramInfoModal, {
        onClose: () => {}
      })
    )

    // 헤더 및 팬메이드 관련 항목
    expect(html).toContain('프로그램 안내 및 법적 고지')
    expect(html).not.toContain(
      'Maple Income의 프로젝트 성격, 넥슨 API 이용 가이드라인 및 데이터 저장 정책을 안내합니다.'
    )
    expect(html).not.toContain('>Fan-made<')
    expect(html).toContain('비공식 팬메이드(Fan-made) 프로젝트')
    expect(html).toContain('(주)넥슨코리아(NEXON Korea Corp.)')
    expect(html).toContain('MapleStory')

    // 넥슨 Open API 관련 항목
    expect(html).toContain('NEXON Open API 이용 및 정책 준수')
    expect(html).toContain('Data based on NEXON Open API')
    expect(html).toContain('Nexon API Key')

    // 데이터 출처 안내
    expect(html).toContain('데이터 출처 및 기준 안내')
    expect(html).toContain('보스 결정석 및 수익 산정')

    // 데이터 저장 방식 안내
    expect(html).toContain('로컬 중심 데이터 저장 &amp; 프라이버시 보호')
    expect(html).toContain('SQLite')
    expect(html).toContain('무단 수집/추적 배제')

    // 법적 고지 및 면책 조항
    expect(html).toContain('법적 고지 및 면책 사항')
    expect(html).toContain('AS-IS')

    // 문의 및 피드백
    expect(html).toContain('문의 및 피드백')
    expect(html).toContain('mapleincome@gmail.com')

    expect(html).toContain('닫기')
  })
})
