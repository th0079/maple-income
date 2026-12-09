import { cx } from '../../design-system'

/**
 * 프로필 배경 그림 (단계 정의는 @shared/profileSkins). 업적·계정 레벨 보상 배경은 테마(팔레트·커스텀)를 따르지 않는
 * 고유 색이다 — Tailwind 색 클래스는 테마가 바꿔 끼우는 색 변수를 읽으므로, 색은 index.css에 고정 색으로 둔다.
 * 배경마다 한 가지 모습(밝은 배경 / 짙은 배경, SKIN_TONE)으로 고정하고, 알약 글자색도 배경 밝기를 따른다.
 * 글자가 읽히도록 바탕 대비를 보장하면서, 컨셉별로 질감·패턴·테두리·효과를 조합한다.
 * - ::before 슬롯: pill-skin-shimmer (빛이 한 번씩 훑고 지나간다)
 * - ::after 슬롯 (서로 배타적): pill-skin-stars · pill-skin-petals · pill-skin-fireflies · pill-skin-embers ·
 *   pill-skin-bubbles · pill-skin-grid · pill-skin-draft · pill-skin-pixel · pill-skin-corona
 * - 배경/테두리: pill-skin-flow (테두리 색 흐름) · pill-skin-holo (홀로그램 프리즘 흐름)
 * 효과는 index.css에 있고, 동작 줄이기 설정이면 멈춘다
 */
const SKIN_CLASS: Record<string, string> = {
  // 기본 배경은 보상이 아니라 테마 색을 따른다
  plain:
    'border border-gray-200/90 bg-white/90 shadow-xs dark:border-slate-700/80 dark:bg-slate-900/80',
  // 업적 보상 배경 (잠재능력 등급·장비 세트·모험/원소/왕실 컨셉)
  'retro-pixel': 'pill-skin-pixel pill-skin-retro-pixel',
  rare: 'pill-skin-rare',
  blueprint: 'pill-skin-draft pill-skin-blueprint',
  epic: 'pill-skin-epic',
  'desert-gold': 'pill-skin-desert-gold',
  unique: 'pill-skin-unique',
  'deep-sea': 'pill-skin-bubbles pill-skin-deep-sea',
  legendary: 'pill-skin-shimmer pill-skin-legendary',
  'crimson-flame': 'pill-skin-shimmer pill-skin-embers pill-skin-crimson-flame',
  arcane: 'pill-skin-shimmer pill-skin-arcane',
  hologram: 'pill-skin-shimmer pill-skin-holo pill-skin-hologram',
  authentic: 'pill-skin-shimmer pill-skin-authentic',
  'emerald-temple': 'pill-skin-shimmer pill-skin-gold pill-skin-emerald-temple',
  pitch: 'pill-skin-shimmer pill-skin-gold pill-skin-pitch',
  'royal-velvet': 'pill-skin-shimmer pill-skin-gold pill-skin-royal-velvet',
  radiance: 'pill-skin-shimmer pill-skin-flow pill-skin-radiance',
  maple: 'pill-skin-shimmer pill-skin-flow pill-skin-maple',
  // 계정 레벨 보상 (계절·자연·하늘·사이버·우주 컨셉)
  'pastel-cloud': 'pill-skin-pastel-cloud',
  spring: 'pill-skin-spring',
  sakura: 'pill-skin-petals pill-skin-sakura',
  summer: 'pill-skin-summer',
  sunset: 'pill-skin-shimmer pill-skin-sunset',
  autumn: 'pill-skin-autumn',
  'forest-mist': 'pill-skin-fireflies pill-skin-forest-mist',
  winter: 'pill-skin-shimmer pill-skin-winter',
  'ink-wash': 'pill-skin-ink-wash',
  aurora: 'pill-skin-shimmer pill-skin-flow pill-skin-aurora',
  'neon-cyber': 'pill-skin-grid pill-skin-flow pill-skin-neon-cyber',
  starlight: 'pill-skin-stars pill-skin-starlight',
  nebula: 'pill-skin-stars pill-skin-nebula',
  eclipse: 'pill-skin-shimmer pill-skin-gold pill-skin-corona pill-skin-flow pill-skin-eclipse',
  golden: 'pill-skin-shimmer pill-skin-gold pill-skin-flow pill-skin-golden'
}

/**
 * 보상 배경의 밝기 — 테마의 밝은·어두운 화면과 상관없이 배경마다 하나. 알약 글자색(index.css의 data-pill-tone 규칙)과
 * 반짝임·별 효과도 이 밝기를 따른다. 기본 배경은 null(테마를 따른다)
 */
const SKIN_TONE: Record<string, 'light' | 'dark'> = {
  'pastel-cloud': 'light',
  'retro-pixel': 'light',
  rare: 'light',
  spring: 'light',
  sakura: 'light',
  epic: 'light',
  summer: 'light',
  'desert-gold': 'light',
  unique: 'light',
  autumn: 'light',
  legendary: 'light',
  winter: 'light',
  'ink-wash': 'light',
  hologram: 'light',
  authentic: 'light',
  radiance: 'light',
  maple: 'light',
  blueprint: 'dark',
  sunset: 'dark',
  'deep-sea': 'dark',
  'forest-mist': 'dark',
  'crimson-flame': 'dark',
  arcane: 'dark',
  aurora: 'dark',
  'emerald-temple': 'dark',
  'neon-cyber': 'dark',
  pitch: 'dark',
  starlight: 'dark',
  'royal-velvet': 'dark',
  nebula: 'dark',
  eclipse: 'dark',
  golden: 'dark'
}

export function pillSkinTone(id: string): 'light' | 'dark' | null {
  return SKIN_TONE[id] ?? null
}

/** 배경 id의 클래스 (모르는 id는 기본) */
export function pillSkinClassName(id: string): string {
  const tone = pillSkinTone(id)
  return cx(SKIN_CLASS[id] ?? SKIN_CLASS.plain, tone && `pill-tone-${tone}`)
}
