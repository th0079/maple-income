import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import CharacterMetaLine from './CharacterMetaLine'

const text = (html: string): string => html.replace(/<[^>]+>/g, '')

describe('캐릭터 둘째 줄', () => {
  it('월드 · 직업 · 레벨 순서이고, 레벨은 말줄임되는 글자와 따로 둔다', () => {
    const html = renderToStaticMarkup(
      <CharacterMetaLine character={{ worldName: '루나', className: '제로', level: 285 }} />
    )
    expect(text(html)).toBe('루나 · 제로 · Lv.285')
    expect(html).toContain('title="루나 · 제로 · Lv.285"')
    expect(html).toMatch(/class="truncate">루나 · 제로</)
    expect(html).toMatch(/class="shrink-0 whitespace-pre tabular-nums"> · Lv\.285</)
  })

  it('받지 못한 항목은 빼고, 모두 없으면 그리지 않는다', () => {
    const line = (character: Parameters<typeof CharacterMetaLine>[0]['character']): string =>
      text(renderToStaticMarkup(<CharacterMetaLine character={character} />))
    expect(line({ level: 285 })).toBe('Lv.285')
    expect(line({ className: '제로' })).toBe('제로')
    expect(renderToStaticMarkup(<CharacterMetaLine character={{ worldName: null }} />)).toBe('')
  })
})
