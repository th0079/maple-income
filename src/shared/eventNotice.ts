/** 이벤트 공지 공통 규칙 (Main·Renderer) */

/** 제목에 "썬데이 메이플"이 있는지 (띄어쓰기 무시 — "스페셜 썬데이 메이플"도 포함) */
export function isSundayMapleTitle(title: string): boolean {
  return title.replace(/\s+/g, '').includes('썬데이메이플')
}
