import { describe, expect, it } from 'vitest'
import { parseInlineMarkdown, parseMarkdownBlocks, toggleMarkdownCheckbox } from './simpleMarkdown'

describe('simpleMarkdown', () => {
  it('제목, 인용문, 코드 블록, 목록, 구분선, 문단을 블록 단위로 파싱한다', () => {
    const source = [
      '# 보스 공략 메모',
      '## 1페이즈',
      '> 바인드 후 극딜',
      '',
      '- 비약 도핑',
      '* 무적기 아끼기',
      '',
      '1. 1극딜',
      '2. 2극딜',
      '',
      '---',
      '```ts',
      'const time = 120',
      '```',
      '',
      '일반 문단 첫 줄',
      '둘째 줄'
    ].join('\n')

    expect(parseMarkdownBlocks(source)).toEqual([
      { type: 'heading', level: 1, text: '보스 공략 메모' },
      { type: 'heading', level: 2, text: '1페이즈' },
      { type: 'blockquote', lines: ['바인드 후 극딜'] },
      { type: 'ul', items: ['비약 도핑', '무적기 아끼기'] },
      {
        type: 'ol',
        items: [
          { number: 1, text: '1극딜' },
          { number: 2, text: '2극딜' }
        ]
      },
      { type: 'hr' },
      { type: 'code', language: 'ts', code: 'const time = 120' },
      { type: 'paragraph', lines: ['일반 문단 첫 줄', '둘째 줄'] }
    ])
  })

  it('체크리스트와 줄 번호를 정확히 파싱하고 특정 줄의 체크 상태를 반전한다', () => {
    const source = ['# 준비물', '', '- [ ] 반빨별', '- [x] 길축', '- [ ] 노블레스'].join('\n')
    expect(parseMarkdownBlocks(source)).toEqual([
      { type: 'heading', level: 1, text: '준비물' },
      {
        type: 'checklist',
        items: [
          { lineIndex: 2, checked: false, text: '반빨별' },
          { lineIndex: 3, checked: true, text: '길축' },
          { lineIndex: 4, checked: false, text: '노블레스' }
        ]
      }
    ])

    const toggled = toggleMarkdownCheckbox(source, 2)
    expect(toggled).toBe(
      ['# 준비물', '', '- [x] 반빨별', '- [x] 길축', '- [ ] 노블레스'].join('\n')
    )
    expect(toggleMarkdownCheckbox(toggled, 3)).toBe(
      ['# 준비물', '', '- [x] 반빨별', '- [ ] 길축', '- [ ] 노블레스'].join('\n')
    )
    expect(toggleMarkdownCheckbox(source, 0)).toBe(source)
  })

  it('인라인 서식과 안전한 http/https 링크만 파싱하고 위험 스킴 링크는 텍스트로 둔다', () => {
    expect(
      parseInlineMarkdown('**굵게** *기울임* ~~취소~~ `코드` [가이드](https://example.com)')
    ).toEqual([
      { type: 'bold', children: [{ type: 'text', text: '굵게' }] },
      { type: 'text', text: ' ' },
      { type: 'italic', children: [{ type: 'text', text: '기울임' }] },
      { type: 'text', text: ' ' },
      { type: 'strike', children: [{ type: 'text', text: '취소' }] },
      { type: 'text', text: ' ' },
      { type: 'code', text: '코드' },
      { type: 'text', text: ' ' },
      { type: 'link', label: '가이드', url: 'https://example.com' }
    ])

    expect(parseInlineMarkdown('[위험](javascript:alert(1))')).toEqual([
      { type: 'text', text: '[위험](javascript:alert(1))' }
    ])
  })
})
