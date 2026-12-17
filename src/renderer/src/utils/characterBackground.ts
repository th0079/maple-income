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

/** 그림 속 캐릭터 몸의 위치. 모두 그림 크기에 대한 %로, 그림을 바꾸면 다시 잰다 */
export interface CharacterBodyBox {
  /** 얼굴 중심의 가로 위치. 탈것에 탄 캐릭터는 탈것까지 카드에 들어오게 얼굴에서 조금 옮긴다 */
  x: number
  /** 머리끝(모자·머리 장식 포함)의 세로 위치 */
  top: number
  /** 발끝의 세로 위치. 탈것에 탄 캐릭터(메카닉·와일드헌터)는 작아 보이지 않게 탈것의 다리 위까지만 잡는다 */
  bottom: number
}

/** 파일명별 몸 위치. 날개·무기·효과 때문에 그림 틀로는 캐릭터 위치를 맞출 수 없어 몸을 기준으로 쓴다 */
export const CHARACTER_BODIES: Record<string, CharacterBodyBox> = {
  나이트로드: { x: 41.5, top: 18.3, bottom: 96.8 },
  나이트워커: { x: 47.7, top: 20.5, bottom: 91.3 },
  다크나이트: { x: 40.2, top: 21.8, bottom: 99.8 },
  '데몬 슬레이어': { x: 36.6, top: 9.7, bottom: 95.3 },
  '데몬 어벤져': { x: 28.5, top: 27, bottom: 98.9 },
  듀얼블레이드: { x: 45.7, top: 12.7, bottom: 90.7 },
  라라: { x: 57, top: 13.8, bottom: 99.1 },
  레테: { x: 47.2, top: 11.6, bottom: 91.9 },
  렌: { x: 42.6, top: 23.8, bottom: 85.1 },
  루미너스: { x: 43.2, top: 7.4, bottom: 90.3 },
  메르세데스: { x: 61.7, top: 0.7, bottom: 87 },
  메카닉: { x: 49, top: 0.4, bottom: 81 },
  미하일: { x: 40.9, top: 21.5, bottom: 99.8 },
  바이퍼: { x: 27.8, top: 35.1, bottom: 99.6 },
  배틀메이지: { x: 44.3, top: 0, bottom: 99.6 },
  보우마스터: { x: 48.5, top: 11.1, bottom: 86.3 },
  블래스터: { x: 36.6, top: 1.1, bottom: 99.8 },
  비숍: { x: 47.2, top: 1.7, bottom: 99.5 },
  섀도어: { x: 37.7, top: 1.2, bottom: 99.1 },
  소울마스터: { x: 46.2, top: 16.4, bottom: 94.1 },
  스트라이커: { x: 37.7, top: 20.2, bottom: 91.5 },
  신궁: { x: 44.8, top: 1.1, bottom: 93.6 },
  아델: { x: 51.9, top: 0.4, bottom: 97.9 },
  아란: { x: 47.9, top: 2.2, bottom: 91 },
  아크: { x: 51.9, top: 2.1, bottom: 99.6 },
  '아크메이지(불,독)': { x: 50.2, top: 4.1, bottom: 97 },
  '아크메이지(썬,콜)': { x: 58.5, top: 0.5, bottom: 94.5 },
  에반: { x: 52.3, top: 1.1, bottom: 93.6 },
  엔젤릭버스터: { x: 60, top: 8, bottom: 95.7 },
  와일드헌터: { x: 45, top: 0.7, bottom: 84 },
  윈드브레이커: { x: 50.2, top: 10.2, bottom: 99.4 },
  은월: { x: 47.7, top: 6.1, bottom: 90.4 },
  일리움: { x: 20.9, top: 4.7, bottom: 99.5 },
  제논: { x: 38.7, top: 0.9, bottom: 99.7 },
  제로: { x: 48.5, top: 10.5, bottom: 97.9 },
  카데나: { x: 47.9, top: 0.4, bottom: 99.3 },
  카이저: { x: 34.5, top: 14, bottom: 96.6 },
  카인: { x: 51.2, top: 5.3, bottom: 98.9 },
  칼리: { x: 53.2, top: 0.8, bottom: 92.2 },
  캐논슈터: { x: 47.2, top: 0.7, bottom: 93.5 },
  캡틴: { x: 41.9, top: 5.3, bottom: 97.8 },
  키네시스: { x: 49.6, top: 2.8, bottom: 99.6 },
  팔라딘: { x: 52.8, top: 2.3, bottom: 96.8 },
  패스파인더: { x: 54.9, top: 0.6, bottom: 99.4 },
  팬텀: { x: 29.8, top: 0.6, bottom: 99.1 },
  플레임위자드: { x: 46.4, top: 13.6, bottom: 96.8 },
  호영: { x: 44.7, top: 2.6, bottom: 96.8 },
  히어로: { x: 49.6, top: 2.5, bottom: 99.3 }
}

const DEFAULT_BODY: CharacterBodyBox = { x: 48, top: 5, bottom: 95 }

/** 카드에 놓을 얼굴 중심의 가로 위치(그림 영역 기준 %)와 머리끝·발끝의 세로 위치(카드 높이 기준 %) */
const FACE_LEFT = 70
const BODY_TOP = 4
const BODY_BOTTOM = 97

/** 직업명에 맞는 그림의 [파일명, URL]을 찾는다 */
function findCharacterBackground(
  className: string | null | undefined,
  assets: Record<string, string>
): [string, string] | null {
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
      return [fileName, url]
    }

    if (normalizeJobName(fileName) === targetKey) {
      return [fileName, url]
    }
  }

  return null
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
  return findCharacterBackground(className, assets)?.[1] ?? null
}

/**
 * 그림 크기·비율과 관계없이 캐릭터 전신이 카드의 같은 자리에 같은 키로 오게 하는 스타일.
 * `position: absolute`인 img에 쓴다 (translate의 %는 그림 자신의 크기 기준)
 */
export function getCharacterBackgroundStyle(
  className?: string | null,
  assets: Record<string, string> = CHARACTER_BACKGROUND_IMAGES
): { left: string; top: string; height: string; transform: string } {
  const fileName = findCharacterBackground(className, assets)?.[0]
  const body = (fileName && CHARACTER_BODIES[fileName]) || DEFAULT_BODY
  const height = ((BODY_BOTTOM - BODY_TOP) / (body.bottom - body.top)) * 100
  return {
    left: `${FACE_LEFT}%`,
    top: `${BODY_TOP}%`,
    height: `${height.toFixed(1)}%`,
    transform: `translate(-${body.x}%, -${body.top}%)`
  }
}
