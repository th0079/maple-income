import type { NoteLink } from '@shared/types'

/** 묶음이 없는 링크의 칸 이름 */
export const UNCATEGORIZED_LINK_LABEL = '미분류'

export const MAX_LINK_TITLE_LENGTH = 40
export const MAX_LINK_CATEGORY_LENGTH = 20
export const MAX_LINK_MEMO_LENGTH = 100

/**
 * 입력한 주소 → 저장할 https 주소. 앞에 주소 방식이 없으면 https://를 붙이고 http://는 https://로 바꾼다
 * (앱은 https 주소만 기본 브라우저로 연다). 읽을 수 없거나 점 없는 이름이면 null
 */
export function normalizeLinkUrl(raw: string): string | null {
  const text = raw.trim()
  if (!text) return null
  const withScheme = /^[a-z][a-z0-9+.-]*:\/\//i.test(text)
    ? text.replace(/^http:\/\//i, 'https://')
    : `https://${text.replace(/^\/+/, '')}`
  try {
    const url = new URL(withScheme)
    if (url.protocol !== 'https:') return null
    if (!url.hostname.includes('.') || url.hostname.startsWith('.')) return null
    return url.toString()
  } catch {
    return null
  }
}

/** 카드에 적을 짧은 주소 — 'maplestory.nexon.com/News' (www.·끝 / 제외) */
export function displayLinkUrl(url: string): string {
  try {
    const parsed = new URL(url)
    const host = parsed.hostname.replace(/^www\./, '')
    const path = parsed.pathname === '/' ? '' : parsed.pathname.replace(/\/$/, '')
    return `${host}${path}`
  } catch {
    return url
  }
}

export interface LinkGroup {
  category: string
  links: NoteLink[]
}

/**
 * 검색어(이름·주소·묶음·메모, 띄어쓰기·대소문자 무시)로 거른 링크를 묶음별로 — 묶음은 가나다순, 미분류는 맨 끝,
 * 묶음 안은 이름순
 */
export function groupNoteLinks(links: readonly NoteLink[], query: string): LinkGroup[] {
  const needle = query.replace(/\s+/g, '').toLowerCase()
  const groups = new Map<string, NoteLink[]>()
  for (const link of links) {
    if (needle) {
      const haystack = `${link.title}${link.url}${link.category ?? ''}${link.memo ?? ''}`
        .replace(/\s+/g, '')
        .toLowerCase()
      if (!haystack.includes(needle)) continue
    }
    const category = link.category?.trim() || UNCATEGORIZED_LINK_LABEL
    const list = groups.get(category)
    if (list) list.push(link)
    else groups.set(category, [link])
  }
  return [...groups.entries()]
    .sort(([a], [b]) => {
      if (a === UNCATEGORIZED_LINK_LABEL) return 1
      if (b === UNCATEGORIZED_LINK_LABEL) return -1
      return a.localeCompare(b, 'ko')
    })
    .map(([category, list]) => ({
      category,
      links: [...list].sort((a, b) => a.title.localeCompare(b.title, 'ko'))
    }))
}

/** 지금 쓰는 묶음 이름 (입력 칸 추천용, 가나다순) */
export function noteLinkCategories(links: readonly NoteLink[]): string[] {
  return [
    ...new Set(links.map((link) => link.category?.trim()).filter((c): c is string => !!c))
  ].sort((a, b) => a.localeCompare(b, 'ko'))
}
