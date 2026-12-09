/**
 * 대시보드 표시명(닉네임) 길이 규칙
 * - 한글·한자·가나 등 넓은 글자는 2칸, 영문·숫자·기호는 1칸으로 센다
 * - 최대 16칸 = 한글 8글자 = 영문 16글자
 */
export const NICKNAME_MAX_WIDTH = 16

/** 한글(자모 포함), CJK 한자, 가나, 전각 문자 */
const WIDE_CHAR_REGEX = /[ᄀ-ᅟ⺀-꓏가-힣豈-﫿︰-﹯＀-｠￠-￦]/

/** 닉네임이 차지하는 칸 수 (한글 2칸, 그 외 1칸) */
export function getNicknameWidth(value: string): number {
  return [...value].reduce((width, char) => width + (WIDE_CHAR_REGEX.test(char) ? 2 : 1), 0)
}

/** 최대 칸 수를 넘지 않도록 뒤를 잘라낸다 (글자 중간이 잘리지 않음) */
export function truncateNickname(value: string, maxWidth: number = NICKNAME_MAX_WIDTH): string {
  let width = 0
  let result = ''
  for (const char of value) {
    const charWidth = WIDE_CHAR_REGEX.test(char) ? 2 : 1
    if (width + charWidth > maxWidth) break
    width += charWidth
    result += char
  }
  return result
}

/** 닉네임도 로그인 계정도 없을 때의 표시명 */
export const DEFAULT_DISPLAY_NAME = '캐릭터'

/**
 * 대시보드·설정·공유 이미지에 보이는 표시명
 * - 닉네임 → 로그인 계정 이메일의 @ 앞부분 → 기본 표시명 순으로 고른다
 * - 로그인하지 않았으면 accountEmail을 넘기지 않는다
 */
export function resolveDisplayName(
  nickname: string | undefined,
  accountEmail?: string | null
): string {
  return nickname?.trim() || accountEmail?.split('@')[0] || DEFAULT_DISPLAY_NAME
}
