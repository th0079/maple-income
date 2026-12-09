import { describe, expect, it } from 'vitest'
import type { NoteLink } from '@shared/types'
import { displayLinkUrl, groupNoteLinks, noteLinkCategories, normalizeLinkUrl } from './noteLinks'

function link(id: string, title: string, category?: string, url = `https://${id}.com/`): NoteLink {
  return {
    id,
    title,
    url,
    ...(category ? { category } : {}),
    createdAt: '2026-11-25T00:00:00.000Z',
    updatedAt: '2026-11-25T00:00:00.000Z'
  }
}

describe('normalizeLinkUrl', () => {
  it('주소 방식이 없으면 https를 붙이고 http는 https로', () => {
    expect(normalizeLinkUrl(' maplestory.nexon.com/News ')).toBe(
      'https://maplestory.nexon.com/News'
    )
    expect(normalizeLinkUrl('http://example.com')).toBe('https://example.com/')
    expect(normalizeLinkUrl('https://openapi.nexon.com/ko/')).toBe('https://openapi.nexon.com/ko/')
  })

  it('읽을 수 없거나 https가 아닌 방식·점 없는 이름은 null', () => {
    expect(normalizeLinkUrl('')).toBeNull()
    expect(normalizeLinkUrl('localhost')).toBeNull()
    expect(normalizeLinkUrl('ftp://example.com')).toBeNull()
    expect(normalizeLinkUrl('file:///C:/a.txt')).toBeNull()
    expect(normalizeLinkUrl('javascript:alert(1)')).toBeNull()
    expect(normalizeLinkUrl('https://')).toBeNull()
  })

  it('짧은 주소는 www.와 끝 /를 뗀다', () => {
    expect(displayLinkUrl('https://www.example.com/')).toBe('example.com')
    expect(displayLinkUrl('https://maplestory.nexon.com/News/')).toBe('maplestory.nexon.com/News')
  })
})

describe('groupNoteLinks', () => {
  const links = [
    link('c', '캐릭터 검색', '정보'),
    link('a', '공식 홈페이지', '공식'),
    link('d', '디스코드'),
    link('b', 'Open API', '공식', 'https://openapi.nexon.com/')
  ]

  it('묶음 가나다순(미분류 맨 끝), 묶음 안은 이름순(한글 먼저)', () => {
    expect(
      groupNoteLinks(links, '').map((group) => [group.category, group.links.map((l) => l.id)])
    ).toEqual([
      ['공식', ['a', 'b']],
      ['정보', ['c']],
      ['미분류', ['d']]
    ])
  })

  it('이름·주소·묶음을 띄어쓰기·대소문자 무시하고 찾는다', () => {
    expect(groupNoteLinks(links, 'open api').flatMap((g) => g.links.map((l) => l.id))).toEqual([
      'b'
    ])
    expect(groupNoteLinks(links, '공식').flatMap((g) => g.links.map((l) => l.id))).toEqual([
      'a',
      'b'
    ])
    expect(groupNoteLinks(links, '없는 말')).toEqual([])
  })

  it('쓰고 있는 묶음 이름', () => {
    expect(noteLinkCategories(links)).toEqual(['공식', '정보'])
  })
})
