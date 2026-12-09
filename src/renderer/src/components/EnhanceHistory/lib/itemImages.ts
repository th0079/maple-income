import { useCharacterStore } from '../../../stores/characterStore'

export function normalizeItemIconUrl(icon: string | null | undefined): string | null {
  if (!icon) return null
  if (icon.startsWith('http://') || icon.startsWith('https://')) return icon
  return `https://open.api.nexon.com/static/maplestory/item/icon/${icon}`
}

const HEROES_EMBLEM_ASSET_BY_CLASS: Record<string, string> = {
  아란: '골드 히어로즈 엠블렘(아란)',
  에반: '골드 히어로즈 엠블렘(에반)',
  루미너스: '골드 히어로즈 엠블렘(루미)',
  메르세데스: '골드 히어로즈 엠블렘(메르)',
  팬텀: '골드 히어로즈 엠블렘(팬텀)',
  은월: '골드 히어로즈 엠블렘(은월)'
}

function getHeroesEmblemImageUrl(normalizedName: string, characterName?: string): string | null {
  if (!normalizedName.includes(normalizeAssetKey('골드 히어로즈 엠블렘'))) return null
  if (!characterName) return null

  const characterClass =
    useCharacterStore.getState().characters.find((character) => character.name === characterName)
      ?.className ?? null

  if (!characterClass) return null

  const assetName = HEROES_EMBLEM_ASSET_BY_CLASS[characterClass]
  if (!assetName) return null

  return LOCAL_ITEM_IMAGE_BY_KEY[normalizeAssetKey(assetName)] ?? null
}

/**
 * 앱에 직접 포함한 아이템 이미지 (assets/items)
 * 대부분의 아이템은 아이템 목록(itemCatalog)에서 찾고, 여기에는 목록으로 해결할 수 없는 것만 둔다.
 *  - 골드 히어로즈 엠블렘: 직업마다 아이콘이 다르지만 이름이 같아 캐릭터 직업으로 구분
 *  - 아이템 목록에 없는 이름의 아이템
 */
export function getLocalItemImageUrl(itemName: string, characterName?: string): string | null {
  const normalizedName = normalizeAssetKey(itemName)
  return (
    getHeroesEmblemImageUrl(normalizedName, characterName) ??
    LOCAL_ITEM_IMAGE_BY_KEY[normalizedName] ??
    null
  )
}

const CUBE_IMAGE_MODULES = import.meta.glob('../../../assets/cubes/*.{png,webp,svg}', {
  eager: true,
  import: 'default'
}) as Record<string, string>
const LOCAL_ITEM_IMAGE_MODULES = import.meta.glob('../../../assets/items/*.{png,webp,svg}', {
  eager: true,
  import: 'default'
}) as Record<string, string>

function getAssetFileKey(path: string): string {
  const filename = path.split('/').pop() ?? path
  return filename.replace(/\.(png|webp|svg)$/i, '')
}

const CUBE_IMAGE_BY_KEY: Record<string, string> = Object.fromEntries(
  Object.entries(CUBE_IMAGE_MODULES).map(([path, url]) => [getAssetFileKey(path), url])
)
const LOCAL_ITEM_IMAGE_BY_KEY: Record<string, string> = Object.fromEntries(
  Object.entries(LOCAL_ITEM_IMAGE_MODULES).map(([path, url]) => [
    normalizeAssetKey(getAssetFileKey(path)),
    url
  ])
)

/** 아이템 이름 비교용 정규화 (공백·괄호·기호 제거) */
export function normalizeAssetKey(value: string): string {
  return value
    .toLowerCase()
    .replace(/\s+/g, '')
    .replace(/[()（）[\]{}<>＜＞]/g, '')
    .replace(/[.,'":\-_/]/g, '')
    .replace(/선택상자/g, '')
}

export function getCubeImageKey(label: string): string | null {
  const normalized = label.toLowerCase().replace(/\s+/g, '')

  // 큐브·스타포스에 쓰는 특수 재화 (어센던트 펄스 링 전용)
  if (normalized.includes('펄스인핸서')) return 'pulse_enhancer'
  if (normalized.includes('에디셔널잠재')) return 'additional_potential'
  if (normalized.includes('잠재능력')) return 'potential'

  if (normalized.includes('프라임') || normalized.includes('prime')) {
    if (normalized.includes('에디') || normalized.includes('addi')) return 'pac'
    return 'pc'
  }

  if (normalized.includes('대적자')) {
    if (normalized.includes('화이트') && normalized.includes('에디')) return 'dwac'
    if (normalized.includes('블랙')) return 'dbc'
  }

  if (normalized.includes('카르마')) {
    if (normalized.includes('화이트') && normalized.includes('에디')) return 'kwac'
    if (normalized.includes('수상한') && normalized.includes('에디')) return 'ksac'
    if (normalized.includes('브론즈') && normalized.includes('에디')) return 'kbac'
    if (normalized.includes('실버')) return 'ksc'
    if (normalized.includes('블랙')) return 'kbc'
    if (normalized.includes('골드')) return 'kgc'
    if (normalized.includes('장인')) return 'kjc'
    if (normalized.includes('명장')) return 'kmc'
  }

  if (normalized.includes('메멘토')) {
    if (normalized.includes('골드')) return 'mgc'
    if (normalized.includes('실버')) return 'msc'
    if (normalized.includes('브론즈')) return 'mbac'
  }

  if (normalized.includes('화이트') && normalized.includes('에디')) return 'wac'
  if (normalized.includes('수상한') && normalized.includes('에디')) return 'sac'
  if (normalized.includes('이벤트') && normalized.includes('골드')) return 'egc'
  if (normalized.includes('이벤트') && normalized.includes('명장')) return 'emc'
  if (normalized.includes('브론즈') && normalized.includes('에디')) return 'bac'
  if (normalized.includes('에디셔널')) return 'ac'
  if (normalized.includes('레드')) return 'rc'
  if (normalized.includes('블랙')) return 'bc'
  if (normalized.includes('명장')) return 'mc'
  if (normalized.includes('장인')) return 'jc'
  if (normalized.includes('수상한')) return 'sc'

  return null
}

export function getCubeImageUrl(label: string): string | null {
  const key = getCubeImageKey(label)
  if (!key) return null
  return CUBE_IMAGE_BY_KEY[key] ?? null
}
