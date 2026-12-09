import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, beforeEach } from 'vitest'
import AddCharacterModal from './index'
import { useSettingsStore } from '../../stores/settingsStore'
import { useCharacterStore } from '../../stores/characterStore'

describe('AddCharacterModal', () => {
  beforeEach(() => {
    useSettingsStore.setState({ hasApiKey: false })
    useCharacterStore.setState({ characters: [] })
  })

  it('캐릭터 추가 모달 헤더와 탭 버튼들을 렌더링한다', () => {
    const html = renderToStaticMarkup(
      createElement(AddCharacterModal, {
        onClose: () => {}
      })
    )

    expect(html).toContain('캐릭터 추가')
    expect(html).toContain('계정 내 캐릭터 빠른 등록')
    expect(html).toContain('직접 검색')
    expect(html).toContain('닫기')
  })

  it('직접 검색 탭에서는 캐릭터명 입력창과 검색 버튼을 렌더링한다', () => {
    const html = renderToStaticMarkup(
      createElement(AddCharacterModal, {
        onClose: () => {},
        initialTab: 'direct'
      })
    )

    expect(html).toContain('placeholder="캐릭터명 입력"')
    expect(html).toContain('검색')
  })

  it('API 키가 없을 때 빠른 등록 탭에서 API 키 등록 안내 문구를 렌더링한다', () => {
    useSettingsStore.setState({ hasApiKey: false })

    const html = renderToStaticMarkup(
      createElement(AddCharacterModal, {
        onClose: () => {},
        initialTab: 'quick'
      })
    )

    expect(html).toContain('넥슨 API 키가 설정되지 않았습니다')
    expect(html).toContain('캐릭터 이름으로 직접 검색하기')
  })

  it('API 키가 등록되어 있을 때 빠른 등록 탭에서 계정 캐릭터 목록 관련 안내를 렌더링한다', () => {
    const html = renderToStaticMarkup(
      createElement(AddCharacterModal, {
        onClose: () => {},
        initialTab: 'quick',
        hasApiKey: true
      })
    )

    expect(html).toContain('계정 내에 260레벨 이상 캐릭터가 없습니다')
  })
})
