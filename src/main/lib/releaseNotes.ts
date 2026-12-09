/**
 * 업데이트 안내 창의 변경 내역 서식 맞추기.
 * electron-updater는 GitHub 릴리스 노트를 HTML(<h3>, <ul>, <li>, <strong> …)로 넘기는데, 화면의 변경 내역
 * 보기(ChangelogViewer)는 CHANGELOG.md와 같은 마크다운만 읽어 태그가 글자 그대로 보였다.
 * HTML이면 보기가 읽는 마크다운(### 머리글, - 목록, 2칸 들여쓴 하위 목록, **굵게**, `코드`)으로 바꾸고,
 * 이미 마크다운이면 그대로 둔다.
 */

/** 릴리스 노트에 쓰이는 HTML 태그가 있는지 — "<조회>" 같은 글자는 태그로 보지 않는다 */
const HTML_TAG = /<\/?(?:h[1-6]|ul|ol|li|p|br|strong|b|em|i|code|a|div|span)\b[^>]*>/i

const ENTITIES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' '
}

function decodeEntities(text: string): string {
  return text.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (match, code: string) => {
    if (code[0] === '#') {
      const value =
        code[1].toLowerCase() === 'x' ? parseInt(code.slice(2), 16) : Number(code.slice(1))
      return Number.isFinite(value) ? String.fromCodePoint(value) : match
    }
    return ENTITIES[code.toLowerCase()] ?? match
  })
}

export function isHtmlReleaseNotes(notes: string): boolean {
  return HTML_TAG.test(notes)
}

/** HTML 릴리스 노트를 변경 내역 보기의 마크다운으로 바꾼다. HTML이 아니면 그대로 돌려준다 */
export function releaseNotesToMarkdown(notes: string): string {
  if (!isHtmlReleaseNotes(notes)) return notes

  const lines: string[] = []
  let prefix = ''
  let text = ''
  let listDepth = 0

  const flush = (): void => {
    const content = text.replace(/\s+/g, ' ').trim()
    if (content) lines.push(`${prefix}${content}`)
    prefix = ''
    text = ''
  }

  for (const token of notes.split(/(<[^>]+>)/g)) {
    if (!token) continue
    const tag = token.match(/^<(\/?)([a-z0-9]+)\b[^>]*>$/i)
    if (!tag) {
      text += decodeEntities(token)
      continue
    }
    const closing = tag[1] === '/'
    const name = tag[2].toLowerCase()
    if (name === 'ul' || name === 'ol') {
      flush()
      listDepth = Math.max(0, listDepth + (closing ? -1 : 1))
    } else if (name === 'li') {
      flush()
      // 변경 내역 보기는 최상위 목록(- )과 하위 목록(  - ) 두 단계를 그린다
      if (!closing) prefix = listDepth > 1 ? '  - ' : '- '
    } else if (/^h[1-6]$/.test(name)) {
      flush()
      if (!closing) prefix = Number(name[1]) <= 2 ? '## ' : '### '
    } else if (name === 'p' || name === 'div' || name === 'br') {
      flush()
    } else if (name === 'strong' || name === 'b') {
      text += '**'
    } else if (name === 'code') {
      text += '`'
    }
    // 그 밖의 태그(a·em·span 등)는 글자만 남긴다
  }
  flush()
  return lines.join('\n')
}
