import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import UpdateModal from './UpdateModal'

describe('UpdateModal', () => {
  it('새 버전 발견(available) 상태에서 버전, 릴리스 노트 및 업데이트 버튼을 렌더링한다', () => {
    const html = renderToStaticMarkup(
      createElement(UpdateModal, {
        stage: 'available',
        version: '2.44.0',
        releaseNotes: '### 신규 기능\n- 새 기능 안내',
        releaseDate: '2026-10-03T12:00:00Z',
        onDownload: () => {},
        onInstall: () => {},
        onClose: () => {},
        onShowChangelog: () => {}
      })
    )

    expect(html).toContain('새로운 업데이트 안내')
    expect(html).toContain('v2.44.0')
    expect(html).toContain('2026-10-03')
    expect(html).toContain('주요 변경 사항 (Changelog)')
    expect(html).toContain('신규 기능')
    expect(html).toContain('새 기능 안내')
    expect(html).toContain('전체 변경 이력 보기')
    expect(html).toContain('업데이트')
    expect(html).toContain('나중에')
  })

  it('다운로드 완료(downloaded) 상태에서는 지금 재시작 버튼을 렌더링한다', () => {
    const html = renderToStaticMarkup(
      createElement(UpdateModal, {
        stage: 'downloaded',
        version: '2.44.0',
        releaseNotes: '### 버그 수정\n- 오류 수정',
        onDownload: () => {},
        onInstall: () => {},
        onClose: () => {},
        onShowChangelog: () => {}
      })
    )

    expect(html).toContain('업데이트 준비 완료')
    expect(html).toContain('지금 재시작')
  })

  it('다운로드 중(downloading) 상태에서는 다운로드 중 텍스트와 진행률(%)을 표시한다', () => {
    const html = renderToStaticMarkup(
      createElement(UpdateModal, {
        stage: 'downloading',
        version: '2.44.0',
        downloadProgress: 45,
        releaseNotes: '테스트 내용',
        onDownload: () => {},
        onInstall: () => {},
        onClose: () => {},
        onShowChangelog: () => {}
      })
    )

    expect(html).toContain('새 버전 다운로드 중')
    expect(html).toContain('다운로드 중... 45%')
    expect(html).toContain('45%')
    expect(html).not.toContain('새 버전 패키지 다운로드 중...')
  })
})
