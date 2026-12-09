const CHARACTER_BACKGROUND_IMAGES = import.meta.glob('../assets/캐릭터배경/*.webp', {
  eager: true,
  import: 'default'
}) as Record<string, string>

/**
 * 직업명 비교를 위한 정규화 (공백 제거 및 소문자 변환)
 */
export function normalizeJobName(name?: string | null): string {
  if (!name) return ''
  return name.replace(/\s+/g, '').toLowerCase()
}

/**
 * 흔히 사용되는 직업 별칭 및 기호 변형 매핑
 */
const CLASS_ALIASES: Record<string, string> = {
  // 아크메이지(불,독)
  아크메이지불독: '아크메이지(불,독)',
  '아크메이지(불/독)': '아크메이지(불,독)',
  '아크메이지(불·독)': '아크메이지(불,독)',
  불독: '아크메이지(불,독)',

  // 아크메이지(썬,콜)
  아크메이지썬콜: '아크메이지(썬,콜)',
  '아크메이지(썬/콜)': '아크메이지(썬,콜)',
  '아크메이지(썬·콜)': '아크메이지(썬,콜)',
  썬콜: '아크메이지(썬,콜)',

  // 캐논슈터 / 캐논마스터 (API 직업명: '캐논마스터')
  캐논마스터: '캐논슈터',
  캐슈: '캐논슈터',

  // 듀얼블레이드
  듀얼블레이더: '듀얼블레이드',

  // 데몬 직업군 (API 반환값은 공백 없음, 에셋 파일명은 공백 포함)
  데몬슬레이어: '데몬 슬레이어',
  데몬어벤져: '데몬 어벤져'
}

/**
 * 직업명에 해당하는 캐릭터 배경 이미지 URL을 반환한다.
 * 공백 차이('데몬슬레이어' vs '데몬 슬레이어', '아크메이지(불, 독)')나
 * 유저 친화적 별칭('아크메이지 불독', '썬콜' 등)도 정규화하여 매칭한다.
 */
export function getCharacterBackgroundImageUrl(
  className?: string | null,
  assets: Record<string, string> = CHARACTER_BACKGROUND_IMAGES
): string | null {
  if (!className) return null
  const trimmed = className.trim()
  if (!trimmed) return null

  const normalizedInput = normalizeJobName(trimmed)
  const resolvedAlias = CLASS_ALIASES[normalizedInput]
  const targetKey = resolvedAlias ? normalizeJobName(resolvedAlias) : normalizedInput

  for (const [path, url] of Object.entries(assets)) {
    const fileName = path
      .split('/')
      .pop()
      ?.replace(/\.webp$/, '')
    if (!fileName) continue

    if (fileName === trimmed || fileName === resolvedAlias) {
      return url
    }

    if (normalizeJobName(fileName) === targetKey) {
      return url
    }
  }

  return null
}

/**
 * CSS background-image 등의 url("...") 선언에서 괄호, 큰따옴표 등 특수문자가
 * CSS 문법 에러(bad-url-token)를 유발하지 않도록 안전하게 따옴표로 감싸 반환한다.
 */
export function formatCssUrl(url: string): string {
  const escaped = url.replace(/\\/g, '\\\\').replace(/"/g, '\\"')
  return `url("${escaped}")`
}
