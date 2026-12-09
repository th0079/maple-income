/**
 * 조건부 className을 공백으로 잇는다 (false·null·undefined·빈 문자열은 버린다).
 * 같은 CSS 속성을 가진 클래스끼리의 충돌은 해결하지 않으므로, 레시피는 서로 겹치는 속성이 없게 나눈다.
 */
export function cx(...parts: Array<string | false | null | undefined>): string {
  return parts.filter(Boolean).join(' ')
}
