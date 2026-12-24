import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import type { ZeroLook } from '@shared/types'
import { cleanBossPartyMembers } from '../../utils/bossParty'
import CharacterImage from './CharacterImage'

const image = (url: string): ZeroLook['alpha'] => ({
  url,
  date: '2026-12-23',
  refreshedAt: '2026-12-24'
})
const look: ZeroLook = {
  alpha: image('alpha.png'),
  beta: image('beta.png'),
  checkedThrough: '2026-12-23'
}
const render = (zeroLook?: ZeroLook): string =>
  renderToStaticMarkup(
    createElement(CharacterImage, { src: 'live.png', alt: '캐릭', look: zeroLook, className: 'c' })
  )

describe('캐릭터 사진', () => {
  it('제로는 알파·베타 두 장을, 나머지는 받은 이미지 한 장만 그린다', () => {
    expect(render(look).match(/src="[^"]+"/g)).toEqual(['src="alpha.png"', 'src="beta.png"'])
    expect(render(look)).toContain('aria-label="캐릭"')
    expect(render()).toContain('<img src="live.png" alt="캐릭" draggable="false" class="c"/>')
  })

  it('한쪽 이미지만 있으면 평소처럼 한 명만 그린다', () => {
    expect(render({ ...look, alpha: null }).match(/src="[^"]+"/g)).toEqual(['src="live.png"'])
  })

  it('파티원 정리에서 제로 이미지를 지우지 않는다', () => {
    expect(cleanBossPartyMembers([{ name: '제로유저', zeroLook: look }])[0].zeroLook).toBe(look)
  })
})
