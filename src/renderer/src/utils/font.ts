/**
 * 앱 글꼴은 테마처럼 기기마다 localStorage에 둔다 (설정 DB·클라우드 동기화 대상 아님).
 * 기본 글꼴은 앱에 넣어 둔 메이플스토리체(index.css @font-face, Tailwind font-sans)라 처음 설치한 PC에서도 같다.
 * 사용자가 고른 글꼴은 이 PC에 설치된 글꼴을 이름으로 쓴다 — 설치되지 않은 글꼴은 기본 글꼴로 그려진다.
 * 사냥 위젯 창도 같은 저장소를 읽고, storage 이벤트로 바뀐 글꼴을 바로 따른다.
 */

/** 앱에 넣어 둔 기본 글꼴 이름 (index.css @font-face와 같게) */
export const APP_DEFAULT_FONT_FAMILY = 'Maplestory'
export const FONT_STORAGE_KEY = 'appFont'

/** 글꼴 이름의 최대 길이 */
export const FONT_NAME_MAX_LENGTH = 64

/** 지정한 글꼴에 없는 글자(이모지 등)와 설치되지 않은 글꼴은 앱 기본 글꼴(메이플스토리체 → 시스템 글꼴)로 그린다 */
export const DEFAULT_FONT_FAMILY_CSS = `"${APP_DEFAULT_FONT_FAMILY}", ui-sans-serif, system-ui, sans-serif, "Apple Color Emoji", "Segoe UI Emoji", "Segoe UI Symbol", "Noto Color Emoji"`

type FontReader = Pick<Storage, 'getItem'>
type FontWriter = Pick<Storage, 'setItem' | 'removeItem'>

/** CSS font-family 문자열을 깨뜨리는 따옴표·역슬래시·세미콜론·중괄호와 제어 문자를 지우고 길이를 자른다 */
export function sanitizeFontFamily(value: string): string {
  return (
    value
      // eslint-disable-next-line no-control-regex
      .replace(/["'\\;{}<>\u0000-\u001f\u007f]/g, '')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, FONT_NAME_MAX_LENGTH)
      .trim()
  )
}

/**
 * 저장된 글꼴 이름. 없거나 글꼴 이름이 아니면 null(앱 기본 글꼴).
 * 저장할 때 늘 정리한 이름만 쓰므로, 정리했을 때 달라지는 값(예: 개발 중 쓰던 JSON 형식)은 버린다
 */
export function readStoredFont(storage?: FontReader): string | null {
  try {
    const raw = (storage ?? localStorage).getItem(FONT_STORAGE_KEY)
    return raw && sanitizeFontFamily(raw) === raw ? raw : null
  } catch {
    // 읽지 못하면 기본 글꼴
    return null
  }
}

/** 고른 글꼴 이름을 기억한다. null(또는 빈 이름)이면 지워 기본 글꼴로 돌아간다 */
export function storeFont(family: string | null, storage?: FontWriter): void {
  try {
    const writer = storage ?? localStorage
    const name = family ? sanitizeFontFamily(family) : ''
    if (name) writer.setItem(FONT_STORAGE_KEY, name)
    else writer.removeItem(FONT_STORAGE_KEY)
  } catch {
    // 기억하지 못해도 이번 실행에는 적용된다
  }
}

/** 글꼴 이름 뒤에 기본 글꼴을 붙인 CSS font-family 값. 이름이 없으면 null(앱 기본 글꼴) */
export function fontFamilyCss(family: string | null): string | null {
  const name = family ? sanitizeFontFamily(family) : ''
  return name ? `"${name}", ${DEFAULT_FONT_FAMILY_CSS}` : null
}

/** 공유 이미지(canvas)의 기본 글꼴 — 앱 글꼴을 고르지 않았거나 고른 글꼴에 없는 글자에 쓴다 */
export const SHARE_IMAGE_DEFAULT_FONT = `"${APP_DEFAULT_FONT_FAMILY}", "Malgun Gothic", sans-serif`

/** 공유 이미지(canvas)에 쓸 font-family 값: 고른 앱 글꼴 → 메이플스토리체 → 맑은 고딕 → sans-serif */
export function shareImageFontFamily(family: string | null | undefined): string {
  const name = family ? sanitizeFontFamily(family) : ''
  return name ? `"${name}", ${SHARE_IMAGE_DEFAULT_FONT}` : SHARE_IMAGE_DEFAULT_FONT
}

/**
 * canvas에 그리기 전에 글꼴을 준비한다. 화면에서 아직 쓰지 않은 굵기는 처음 그릴 때 기본 글꼴로 나올 수 있어
 * 쓰는 굵기를 미리 불러 둔다 (설치되지 않았거나 불러오지 못하면 기본 글꼴로 그린다)
 */
export async function loadShareImageFont(fontFamily: string): Promise<void> {
  try {
    await Promise.all([
      document.fonts.load(`16px ${fontFamily}`, '가A1'),
      document.fonts.load(`bold 16px ${fontFamily}`, '가A1')
    ])
  } catch {
    // 불러오지 못하면 기본 글꼴로 그린다
  }
}

type FontRoot = Pick<HTMLElement, 'style'>

/**
 * <html>의 인라인 font-family를 고른 글꼴로 맞춘다. 모든 요소가 물려받고(입력란·버튼은 preflight가 inherit),
 * font-mono를 쓴 숫자 표시는 그대로 고정폭 글꼴을 쓴다. 기본 글꼴(null)이면 인라인 값을 지워 preflight 값으로 돌아간다.
 */
export function applyFont(family: string | null, root?: FontRoot): void {
  const target = root ?? document.documentElement
  const css = fontFamilyCss(family)
  if (css) target.style.setProperty('font-family', css)
  else target.style.removeProperty('font-family')
}

/** 글자 너비를 재는 함수 — CSS font 값(예: '72px "Malgun Gothic", monospace')으로 그린 문자열의 너비 */
export type TextMeasurer = (font: string, text: string) => number

const PROBE_TEXT = '가나다라마바사 mmmmmmmmmmlli 0123456789'
/** 한글 글자만 — 한글 글자가 없는 글꼴은 이 글자들을 뒤의 기본 글꼴로 그려 너비가 같아진다 */
const HANGUL_PROBE_TEXT = '가나다라마바사아자차카타파하'
const PROBE_BASES = ['monospace', 'serif', 'sans-serif'] as const

/**
 * 글꼴이 이 PC에 설치됐는지 — 기본 글꼴만으로 그린 너비와 그 글꼴을 앞에 둔 너비가 하나라도 다르면 설치된 것이다.
 * 기본 글꼴 세 가지와 모두 같으면(설치되지 않아 대체됐거나, 우연히 셋 다 같은 너비) 설치되지 않은 것으로 본다.
 * text를 한글만으로 주면 한글 글자를 가진 글꼴인지 확인한다.
 */
export function isFontInstalled(
  family: string,
  measure: TextMeasurer,
  text: string = PROBE_TEXT
): boolean {
  const name = sanitizeFontFamily(family)
  if (!name) return false
  return PROBE_BASES.some(
    (base) => measure(`72px "${name}", ${base}`, text) !== measure(`72px ${base}`, text)
  )
}

/** 글꼴에 한글 글자가 있는지 (한글이 없는 글꼴은 한글을 기본 글꼴로 그린다) */
export function supportsHangul(family: string, measure: TextMeasurer): boolean {
  return isFontInstalled(family, measure, HANGUL_PROBE_TEXT)
}

/** 영문 이름으로만 알려 주는 Windows 기본·자주 쓰는 한글 글꼴의 한글 이름 (목록 표시·검색용) */
const KOREAN_FONT_NAMES: Readonly<Record<string, string>> = {
  'Malgun Gothic': '맑은 고딕',
  Gulim: '굴림',
  GulimChe: '굴림체',
  Dotum: '돋움',
  DotumChe: '돋움체',
  Batang: '바탕',
  BatangChe: '바탕체',
  Gungsuh: '궁서',
  GungsuhChe: '궁서체',
  'New Gulim': '새굴림',
  'Hancom Gothic': '한컴 고딕',
  'HCR Batang': '함초롬바탕',
  'HCR Dotum': '함초롬돋움',
  HYGothic: 'HY고딕',
  'HYGothic-Extra': 'HY견고딕',
  Maplestory: '메이플스토리',
  NanumGothic: '나눔고딕',
  NanumMyeongjo: '나눔명조',
  NanumSquare: '나눔스퀘어',
  NanumBarunGothic: '나눔바른고딕'
}

/** 목록에 함께 보여 줄 한글 이름 (없으면 null) */
export function koreanFontName(family: string): string | null {
  return Object.hasOwn(KOREAN_FONT_NAMES, family) ? KOREAN_FONT_NAMES[family] : null
}

/**
 * 설치된 글꼴 목록(Local Font Access API 결과)을 글꼴 이름만 겹치지 않게 모아 이름순으로 정렬한다.
 * font-family 값에 넣을 수 없는 문자가 든 이름은 그 이름으로 적용할 수 없으므로 뺀다.
 */
export function uniqueFontFamilies(fonts: ReadonlyArray<{ family: string }>): string[] {
  const families = new Set<string>()
  for (const { family } of fonts) {
    if (family && sanitizeFontFamily(family) === family) families.add(family)
  }
  return [...families].sort((a, b) => a.localeCompare(b, 'ko', { sensitivity: 'base' }))
}

/** 캔버스로 글자 너비를 잰다. 캔버스를 만들 수 없으면 null(설치 여부를 알 수 없음) */
export function createCanvasMeasurer(): TextMeasurer | null {
  try {
    const context = document.createElement('canvas').getContext('2d')
    if (!context) return null
    return (font, text) => {
      context.font = font
      return context.measureText(text).width
    }
  } catch {
    return null
  }
}
