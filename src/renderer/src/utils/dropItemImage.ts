import { getItemIconUrlByItemId } from '@shared/itemIcon'
import { DROP_ITEM_IDS } from './dropItemIds'

const dropModules = import.meta.glob<{ default: string }>('../assets/drop/*', { eager: true })

const DROP_IMAGES: Record<string, string> = {}
for (const [path, mod] of Object.entries(dropModules)) {
  const filename = path.split('/').pop()!
  DROP_IMAGES[filename] = mod.default
}

const DROP_IMAGE_EXTENSIONS = ['png', 'webp', 'jpg', 'jpeg', 'svg']

const DROP_IMAGE_MAP: Record<string, string> = {
  '루즈 컨트롤 머신 마크': '루즈컨트롤머신마크.png',
  '마력이 깃든 안대': '마력이깃든안대.webp',
  '컴플리트 언더컨트롤': '컴플리트언더컨트롤.png',
  '몽환의 벨트': '몽환의벨트.png',
  '고통의 근원': '고통의근원.png',
  '커맨더 포스 이어링': '커맨더포스이어링.webp',
  '거대한 공포': '거대한공포.webp',
  '창세의 뱃지': '창세의뱃지.png',
  '저주받은 마도서': '저주받은마도서선택상자.webp',
  '저주받은 마도서 선택 상자': '저주받은마도서선택상자.webp',
  '미트라의 분노': '미트라의분노선택상자.webp',
  '미트라의 분노 선택 상자': '미트라의분노선택상자.webp',
  '근원의 속삭임': '근원의속삭임.webp',
  '황홀한 악몽': '황홀한악몽.png',
  '죽음의 맹세': '죽음의맹세.png',
  '불멸의 유산': '불멸의유산.webp',
  '오만의 원죄': '오만의원죄.png',
  '생명의 연마석': '생명의연마석.webp',
  '신념의 연마석': '신념의연마석.webp',
  '1단계 소울 에테르': '소울에테르1단계.webp',
  '2단계 소울 에테르': '소울에테르2단계.webp',
  '3단계 소울 에테르': '소울에테르3단계.webp',
  '4단계 소울 에테르': '소울에테르4단계.webp',
  '리스트레인트 링 Lv4': '리스트레인트 링 Lv4.png',
  '컨티뉴어스 링 Lv4': '컨티뉴어스 링 Lv4.png',
  '익셉셔널 해머 (귀고리)': '익셉셔널해머(귀고리).png',
  '익셉셔널 해머 (눈장식)': '익셉셔널해머(눈장식).png',
  '익셉셔널 해머 (벨트)': '익셉셔널해머(벨트).png',
  '익셉셔널 해머 (얼굴장식)': '익셉셔널해머(얼굴장식).png',
  '익셉셔널 해머 (훈장)': '익셉셔널해머(훈장).png',
  '익셉셔널 해머 (포켓)': '익셉셔널해머(포켓).png',
  '익셉셔널 해머 (펜던트)': '익셉셔널해머(펜던트).png',
  '에테르넬 모자/상의/하의/견장 상자': '모상하견.png',
  '에테르넬 장갑/신발/망토 상자': '장신망.webp'
}

function normalizeDropImageKey(value: string): string {
  return value
    .normalize('NFC')
    .toLowerCase()
    .replace(/\u200b/g, '')
    .trim()
    .replace(/\s+/g, '')
    .replace(/[()（）[\]{}]/g, '')
    .replace(/[.,'":\-_/]/g, '')
    .replace(/선택\s*상자/g, '')
}

// 파일명 기반 정규화 맵으로 매핑 누락/문자 정규화 차이를 흡수한다.
const DROP_IMAGE_BY_NORMALIZED_KEY: Record<string, string> = {}
for (const filename of Object.keys(DROP_IMAGES)) {
  const baseName = filename.replace(/\.[^.]+$/, '')
  const key = normalizeDropImageKey(baseName)
  if (key && !DROP_IMAGE_BY_NORMALIZED_KEY[key]) {
    DROP_IMAGE_BY_NORMALIZED_KEY[key] = DROP_IMAGES[filename]
  }
}

/**
 * 드롭 아이템 아이콘: 앱에 넣은 그림(assets/drop) → 보스 드롭 아이템 번호로 만든 넥슨 아이콘 주소(dropItemIds) 순.
 * 둘 다 없으면 undefined (등록할 때 저장한 iconUrl을 쓰거나 기본 아이콘)
 */
export function getDropImage(name: string): string | undefined {
  const cleanName = name.normalize('NFC').trim()
  return getBundledDropImage(cleanName) ?? getDropItemIconUrl(cleanName)
}

function getDropItemIconUrl(cleanName: string): string | undefined {
  const itemId = DROP_ITEM_IDS[cleanName]
  return (itemId && getItemIconUrlByItemId(itemId)) || undefined
}

function getBundledDropImage(cleanName: string): string | undefined {
  const mappedFilename = DROP_IMAGE_MAP[cleanName]
  if (mappedFilename && DROP_IMAGES[mappedFilename]) {
    return DROP_IMAGES[mappedFilename]
  }

  for (const ext of DROP_IMAGE_EXTENSIONS) {
    const direct = DROP_IMAGES[`${cleanName}.${ext}`]
    if (direct) return direct
  }

  const normalized = normalizeDropImageKey(cleanName)
  return DROP_IMAGE_BY_NORMALIZED_KEY[normalized]
}
