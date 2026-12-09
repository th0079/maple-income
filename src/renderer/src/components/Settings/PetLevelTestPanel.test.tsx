import { resetFakeWindow } from '../../test/fakeWindow'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it } from 'vitest'
import { ACHIEVEMENTS } from '@shared/achievements'
import PetLevelTestPanel from './PetLevelTestPanel'

function render(): string {
  return renderToStaticMarkup(createElement(PetLevelTestPanel))
}

/** 단추 글자로 그 단추가 막혀 있는지 */
function isDisabled(html: string, label: string): boolean {
  const button = html.split('<button').find((part) => part.includes(label))
  return !!button && /\sdisabled=""/.test(button.split('>')[0])
}

beforeEach(() => resetFakeWindow())

describe('출석 레벨·업적 테스트 패널', () => {
  it('업적이 없으면 모두 달성만 누를 수 있고, 레벨 보상 배경 레벨도 바로 가기에 있다', () => {
    const html = render()
    expect(html).toContain('출석 레벨·업적 테스트')
    expect(html).toContain(`0 / ${ACHIEVEMENTS.length}`)
    expect(isDisabled(html, '업적 모두 달성')).toBe(false)
    expect(isDisabled(html, '업적 모두 지우기')).toBe(true)
    for (const level of [30, 50, 70, 99]) expect(html).toContain(`Lv.${level}</button>`)
  })
})
// 서버 렌더는 zustand 스토어의 처음 상태만 읽으므로, 업적을 모두 달성한 뒤의 동작은
// stores/progressStore.test.ts의 '업적 테스트 (개발 모드)'가 확인한다
