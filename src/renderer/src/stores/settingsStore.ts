import { create } from 'zustand'
import { v4 as uuidv4 } from 'uuid'
import type {
  BossPriceOverrides,
  EventNoticeState,
  LedgerCategory,
  NoticeBoardKind,
  LedgerPreset,
  PriceHistoryPoint,
  RendererAppSettings
} from '@shared/types'
import { EMPTY_EVENT_NOTICE_STATE, normalizeEventNoticeState } from '../utils/eventNotices'
import {
  appendSolErdaPriceHistory,
  normalizeSolErdaPriceHistory,
  removeSolErdaPriceHistoryAt
} from '../utils/solErdaPriceHistory'
import {
  BOSS_MAP,
  countSeasonBossPriceOverrides,
  normalizeSeasonBossPrices,
  staleBossPriceOverrideKeys,
  type NormalizedSeasonBossPrices,
  type SeasonBossPrices
} from '@shared/bossRegistry'
import { profileApi, storeApi } from '../services/bridge'
import { useNoticeStore } from './noticeStore'
import type { CardStyle, SummaryCardColors, ThemeId, ThemePalette } from '../design-system'
import {
  readStoredCardColors,
  readStoredCardStyle,
  readStoredCustomPalette,
  readStoredTheme,
  storeCardColors,
  storeCardStyle,
  storeCustomPalette,
  storeTheme,
  type CardColorOverrides
} from '../utils/theme'
import { readStoredFont, storeFont } from '../utils/font'
import {
  parseCycleBarColors,
  readStoredCycleBarColors,
  storeCycleBarColors,
  type CycleBarColors
} from '../utils/cycleBarColors'
import {
  EMPTY_LEDGER_CATEGORIES,
  normalizeLedgerCategories,
  withAddedCategory,
  withRemovedCategory,
  withRenamedCategory,
  type LedgerCategoryLists,
  type LedgerType
} from '../utils/ledgerCategories'
import {
  normalizeLedgerPresets,
  withAddedLedgerPreset,
  withRemovedLedgerPreset,
  withReplacedPresetCategory,
  withUpdatedLedgerPreset
} from '../utils/ledgerPresets'
import { areCubePricesEqual, normalizeCubePrices } from '../utils/cubePrices'

/** 프로필 설정창에서 바꾼 항목만 담는다 */
export interface UserProfilePatch {
  userNickname?: string
  userAvatar?: string
}

interface SettingsState {
  /** API 키를 저장했는지 — 키 원문은 Main에만 있다 (AGENTS.md §5) */
  hasApiKey: boolean
  /** 저장된 키의 뒤 4자리 (설정 화면 표시용) */
  apiKeyHint: string
  /** 유저 프로필 — 모든 계정이 함께 쓴다 (Main profiles.json, 계정을 바꿔도 그대로) */
  userNickname: string
  userAvatar: string
  /** 기기별 화면 테마 (localStorage, utils/theme.ts) */
  theme: ThemeId
  /** 커스텀 테마의 4색 (theme이 'custom'일 때 적용) */
  customPalette: ThemePalette
  /** 화이트·다크 테마의 대시보드 카드 색 방식 (localStorage, utils/theme.ts) */
  cardStyle: CardStyle
  /** 테마별로 직접 고른 대시보드 카드 색 (localStorage, utils/theme.ts). 없는 테마는 기본 카드 색 */
  cardColors: CardColorOverrides
  /** 직접 고른 캐릭터 카드 주간·일간·월간·완료 진행 막대 색 (localStorage, utils/cycleBarColors.ts). 없는 항목은 기본 색 */
  cycleBarColors: CycleBarColors
  /** 기기별 앱 글꼴 — 이 PC에 설치된 글꼴 이름, null이면 앱 기본 글꼴 (localStorage, utils/font.ts) */
  font: string | null
  goalAsset: number
  currentAsset: number
  cashPerHundredMillionWon: number
  goalStartAsset: number
  goalStartDate: string
  seasonBossPrices: NormalizedSeasonBossPrices
  solErdaFragmentPrice: number
  /** 솔 에르다 조각 시세 변동 이력 */
  solErdaFragmentPriceHistory: PriceHistoryPoint[]
  /** 직접 넣은 보스 결정 가격 (앱 기본 가격이 바뀐 것은 불러올 때 지운다) */
  bossPriceOverrides: BossPriceOverrides
  /** 사용자가 붙인 메이플 ID 이름 (메이플 ID 묶음 키 → 이름) */
  mapleIdNames: Record<string, string>
  /** 사용자가 붙인 대시보드 주간 결정 제한 줄 이름 (crystalLimitKey → 이름) */
  crystalLimitNames: Record<string, string>
  /** 사용자가 만든 가계부 카테고리 (수입·지출별) */
  ledgerCategories: LedgerCategoryLists
  /** 가계부 자주 쓰는 내역 프리셋 */
  ledgerPresets: LedgerPreset[]
  /** 이벤트 페이지 NEW 기준 */
  eventNotices: EventNoticeState
  /** 사용자가 등록한 큐브 개당 가격 (큐브 이름 → 메소) */
  cubePrices: Record<string, number>
  loaded: boolean
  load: () => Promise<void>
  save: (apiKey: string) => Promise<void>
  setUserProfile: (profile: UserProfilePatch) => Promise<void>
  setGoalAsset: (goalAsset: number) => Promise<void>
  setCurrentAsset: (currentAsset: number) => Promise<void>
  setCashPerHundredMillionWon: (value: number) => Promise<void>
  setGoalTracking: (goalAsset: number, startAsset: number, mode?: 'keep' | 'reset') => Promise<void>
  setSeasonBossPrices: (prices: SeasonBossPrices) => Promise<void>
  setSolErdaFragmentPrice: (price: number) => Promise<void>
  removeSolErdaFragmentPriceHistory: (index: number) => Promise<void>
  /** 보스 결정 가격을 직접 정한다. null이거나 앱 기본 가격과 같으면 지워 앱 가격으로 돌아간다 */
  setBossPriceOverride: (bossKey: string, price: number | null) => Promise<void>
  /** 직접 넣은 결정 가격을 모두 지운다 */
  clearBossPriceOverrides: () => Promise<void>
  /** 메이플 ID 이름을 정한다. 비우면 지워 대표 캐릭터 이름으로 돌아간다 (앞뒤 공백 제거, MAPLE_ID_NAME_MAX_LENGTH자까지) */
  setMapleIdName: (mapleIdGroup: string, name: string | null) => Promise<void>
  /** 주간 결정 제한 줄 이름을 저장한다 (비우면 원래 이름으로 돌아간다) */
  setCrystalLimitName: (limitKey: string, name: string) => Promise<void>
  /**
   * 만든 가계부 카테고리 목록을 바꾼다 (더하기·이름 바꾸기·빼기). 쓸 수 없는 이름이면 바꾸지 않고 false.
   * 기록의 카테고리는 바꾸지 않는다 — 이름 바꾸기·지우기는 가계부 스토어 replaceCategory와 함께 쓴다
   */
  addLedgerCategory: (type: LedgerType, name: string) => Promise<boolean>
  renameLedgerCategory: (type: LedgerType, from: string, to: string) => Promise<boolean>
  removeLedgerCategory: (type: LedgerType, name: string) => Promise<boolean>
  addLedgerPreset: (input: Omit<LedgerPreset, 'id'>) => Promise<LedgerPreset | null>
  updateLedgerPreset: (id: string, updates: Omit<LedgerPreset, 'id'>) => Promise<boolean>
  removeLedgerPreset: (id: string) => Promise<boolean>
  /** 이벤트 페이지를 본 기록 (이보다 큰 공지만 다음에 NEW) */
  markEventNoticesSeen: (maxNoticeId: number) => Promise<void>
  /** 공지 탭(공지·업데이트·캐시샵)을 본 기록 (이보다 큰 공지만 다음에 NEW) */
  markNoticeBoardSeen: (kind: NoticeBoardKind, maxNoticeId: number) => Promise<void>
  /** 큐브 개당 가격 맵을 저장한다 (0 이하는 제거) */
  setCubePrices: (prices: Record<string, number>) => Promise<void>
  replaceLedgerPresetCategory: (
    type: LedgerType,
    from: string,
    to: LedgerCategory
  ) => Promise<boolean>
  setTheme: (theme: ThemeId) => void
  setCustomPalette: (palette: ThemePalette) => void
  setCardStyle: (style: CardStyle) => void
  /** 그 테마의 카드 색을 직접 고른 색으로 바꾼다. null이면 지워 테마 기본 카드 색으로 돌아간다 */
  setThemeCardColors: (theme: ThemeId, colors: SummaryCardColors | null) => void
  /** 진행 막대 색을 바꾼다. 빈 값이면 모두 기본 색으로 돌아간다 */
  setCycleBarColors: (colors: CycleBarColors) => void
  setFont: (font: string | null) => void
}

/** 메이플 ID 이름 최대 글자 수 (사이드바 단추·게이지 줄에 들어가게) */
export const MAPLE_ID_NAME_MAX_LENGTH = 12

/** 저장된 이름 목록(메이플 ID·주간 결정 제한 줄)에서 문자열이 아니거나 빈 값을 뺀다 */
function normalizeNames(value: unknown): Record<string, string> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {}
  return Object.fromEntries(
    Object.entries(value as Record<string, unknown>)
      .filter((entry): entry is [string, string] => typeof entry[1] === 'string')
      .map(([group, name]) => [group, name.trim().slice(0, MAPLE_ID_NAME_MAX_LENGTH)])
      .filter(([group, name]) => group && name)
  )
}

// 설정 저장은 바뀐 필드만 보낸다 (Main이 읽고 합치고 쓰므로 사냥 위젯 등 다른 창의 저장과 섞이지 않는다)
export const useSettingsStore = create<SettingsState>((set, get) => {
  /** 만든 카테고리 목록을 next로 저장한다 (바뀐 게 없으면 저장하지 않고 false) */
  async function saveLedgerCategories(next: LedgerCategoryLists): Promise<boolean> {
    if (next === get().ledgerCategories) return false
    await storeApi.patchSettings({ ledgerCategories: next })
    set({ ledgerCategories: next })
    return true
  }

  /** 가계부 프리셋 목록을 next로 저장한다 (바뀐 게 없으면 저장하지 않고 false) */
  async function saveLedgerPresets(next: LedgerPreset[]): Promise<boolean> {
    if (next === get().ledgerPresets) return false
    await storeApi.patchSettings({ ledgerPresets: next })
    set({ ledgerPresets: next })
    return true
  }

  return {
    hasApiKey: false,
    apiKeyHint: '',
    userNickname: '',
    userAvatar: '',
    theme: readStoredTheme(),
    customPalette: readStoredCustomPalette(),
    cardStyle: readStoredCardStyle(),
    cardColors: readStoredCardColors(),
    cycleBarColors: readStoredCycleBarColors(),
    font: readStoredFont(),
    goalAsset: 0,
    currentAsset: 0,
    cashPerHundredMillionWon: 0,
    goalStartAsset: 0,
    goalStartDate: '',
    seasonBossPrices: normalizeSeasonBossPrices(),
    solErdaFragmentPrice: 0,
    solErdaFragmentPriceHistory: [],
    bossPriceOverrides: {},
    mapleIdNames: {},
    crystalLimitNames: {},
    ledgerCategories: EMPTY_LEDGER_CATEGORIES,
    ledgerPresets: [],
    eventNotices: EMPTY_EVENT_NOTICE_STATE,
    cubePrices: {},
    loaded: false,

    load: async () => {
      const [settings, user]: [RendererAppSettings, { nickname: string; avatar: string }] =
        await Promise.all([storeApi.getSettings(), profileApi.getUserProfile()])
      const seasonPrices = normalizeSeasonBossPrices(settings.seasonBossPrices)
      const savedOverrides = settings.bossPriceOverrides ?? {}
      const staleKeys = staleBossPriceOverrideKeys(savedOverrides)
      const activeOverrides: BossPriceOverrides = Object.fromEntries(
        Object.entries(savedOverrides).filter(([key]) => !staleKeys.includes(key))
      )
      set({
        hasApiKey: settings.hasApiKey,
        apiKeyHint: settings.apiKeyHint,
        userNickname: user?.nickname ?? '',
        userAvatar: user?.avatar ?? '',
        goalAsset: settings.goalAsset || 0,
        currentAsset: settings.currentAsset || 0,
        cashPerHundredMillionWon: settings.cashPerHundredMillionWon || 0,
        goalStartAsset: settings.goalStartAsset || 0,
        goalStartDate: settings.goalStartDate || '',
        seasonBossPrices: seasonPrices,
        solErdaFragmentPrice: settings.solErdaFragmentPrice || 0,
        solErdaFragmentPriceHistory: normalizeSolErdaPriceHistory(
          settings.solErdaFragmentPriceHistory
        ),
        bossPriceOverrides: activeOverrides,
        mapleIdNames: normalizeNames(settings.mapleIdNames),
        crystalLimitNames: normalizeNames(settings.crystalLimitNames),
        ledgerCategories: normalizeLedgerCategories(settings.ledgerCategories),
        ledgerPresets: normalizeLedgerPresets(settings.ledgerPresets),
        eventNotices: normalizeEventNoticeState(settings.eventNotices),
        cubePrices: normalizeCubePrices(settings.cubePrices),
        loaded: true
      })
      // 앱이 업데이트되어 기본 가격이 바뀐 보스는 직접 넣은 가격을 지우고 알린다
      if (staleKeys.length > 0) {
        // 지우기 저장이 실패해도 지난 가격은 buildBossMap이 쓰지 않으므로 불러오기를 멈추지 않는다 (다음 실행 때 다시 지운다)
        await storeApi.patchSettings({ bossPriceOverrides: activeOverrides }).catch(() => undefined)
        useNoticeStore
          .getState()
          .pushNotice(
            `결정 가격 업데이트로 직접 입력한 보스 가격 ${staleKeys.length}개를 앱 가격으로 되돌렸습니다`,
            'info'
          )
      }
    },

    save: async (apiKey: string) => {
      // 빈 키는 Main이 저장하지 않는다 (저장된 키 유지). 저장 결과의 표시 값으로 맞춘다
      const saved = await storeApi.patchSettings({ apiKey })
      set({ hasApiKey: saved.hasApiKey, apiKeyHint: saved.apiKeyHint })
    },

    // 닉네임과 이미지를 함께 바꿔도 한 요청으로 보내 한쪽만 저장되는 일이 없게 한다 (계정 공통 프로필)
    setUserProfile: async (profile: UserProfilePatch) => {
      const saved = await profileApi.setUserProfile({
        ...(profile.userNickname !== undefined ? { nickname: profile.userNickname } : {}),
        ...(profile.userAvatar !== undefined ? { avatar: profile.userAvatar } : {})
      })
      set({ userNickname: saved.nickname, userAvatar: saved.avatar })
    },

    setGoalAsset: async (goalAsset: number) => {
      await storeApi.patchSettings({ goalAsset })
      set({ goalAsset })
    },

    setCurrentAsset: async (currentAsset: number) => {
      const goalStartDate = new Date().toISOString()
      await storeApi.patchSettings({ currentAsset, goalStartAsset: currentAsset, goalStartDate })
      set({ currentAsset, goalStartAsset: currentAsset, goalStartDate })
    },

    setCashPerHundredMillionWon: async (cashPerHundredMillionWon: number) => {
      await storeApi.patchSettings({ cashPerHundredMillionWon })
      set({ cashPerHundredMillionWon })
    },

    setBossPriceOverride: async (key: string, price: number | null) => {
      const template = BOSS_MAP.get(key)
      if (!template || template.resetType === 'seasonal') return
      const next: BossPriceOverrides = { ...get().bossPriceOverrides }
      if (price === null || !Number.isFinite(price) || price <= 0 || price === template.price) {
        if (!(key in next)) return
        delete next[key]
      } else {
        next[key] = { price: Math.floor(price), basePrice: template.price }
      }
      await storeApi.patchSettings({ bossPriceOverrides: next })
      set({ bossPriceOverrides: next })
    },

    setMapleIdName: async (mapleIdGroup: string, name: string | null) => {
      const group = mapleIdGroup.trim()
      if (!group) return
      const trimmed = (name ?? '').trim().slice(0, MAPLE_ID_NAME_MAX_LENGTH)
      const current = get().mapleIdNames
      if ((current[group] ?? '') === trimmed) return
      const next = { ...current }
      if (trimmed) next[group] = trimmed
      else delete next[group]
      await storeApi.patchSettings({ mapleIdNames: next })
      set({ mapleIdNames: next })
    },

    setCrystalLimitName: async (limitKey: string, name: string) => {
      const trimmed = name.trim().slice(0, MAPLE_ID_NAME_MAX_LENGTH)
      const current = get().crystalLimitNames
      if ((current[limitKey] ?? '') === trimmed) return
      const next = { ...current }
      if (trimmed) next[limitKey] = trimmed
      else delete next[limitKey]
      await storeApi.patchSettings({ crystalLimitNames: next })
      set({ crystalLimitNames: next })
    },

    addLedgerCategory: (type, name) =>
      saveLedgerCategories(withAddedCategory(get().ledgerCategories, type, name)),

    renameLedgerCategory: (type, from, to) =>
      saveLedgerCategories(withRenamedCategory(get().ledgerCategories, type, from, to)),

    removeLedgerCategory: (type, name) =>
      saveLedgerCategories(withRemovedCategory(get().ledgerCategories, type, name)),

    addLedgerPreset: async (input) => {
      const candidate: LedgerPreset = { ...input, id: uuidv4() }
      const next = withAddedLedgerPreset(get().ledgerPresets, candidate)
      if (!(await saveLedgerPresets(next))) return null
      return next.find((item) => item.id === candidate.id) ?? null
    },

    updateLedgerPreset: (id, updates) =>
      saveLedgerPresets(withUpdatedLedgerPreset(get().ledgerPresets, id, updates)),

    removeLedgerPreset: (id) => saveLedgerPresets(withRemovedLedgerPreset(get().ledgerPresets, id)),

    replaceLedgerPresetCategory: (type, from, to) =>
      saveLedgerPresets(withReplacedPresetCategory(get().ledgerPresets, type, from, to)),

    markEventNoticesSeen: async (maxNoticeId) => {
      const current = get().eventNotices
      if (current.lastSeenNoticeId !== null && current.lastSeenNoticeId >= maxNoticeId) return
      const next = { ...current, lastSeenNoticeId: maxNoticeId }
      set({ eventNotices: next })
      await storeApi.patchSettings({ eventNotices: next })
    },

    markNoticeBoardSeen: async (kind, maxNoticeId) => {
      const current = get().eventNotices
      const seen = current.boardLastSeen[kind]
      if (seen !== undefined && seen >= maxNoticeId) return
      const next = { ...current, boardLastSeen: { ...current.boardLastSeen, [kind]: maxNoticeId } }
      set({ eventNotices: next })
      await storeApi.patchSettings({ eventNotices: next })
    },

    setCubePrices: async (prices: Record<string, number>) => {
      const next = normalizeCubePrices(prices)
      if (areCubePricesEqual(get().cubePrices, next)) return
      await storeApi.patchSettings({ cubePrices: next })
      set({ cubePrices: next })
    },

    clearBossPriceOverrides: async () => {
      const { bossPriceOverrides, seasonBossPrices } = get()
      if (
        Object.keys(bossPriceOverrides).length === 0 &&
        countSeasonBossPriceOverrides(seasonBossPrices) === 0
      ) {
        return
      }
      const cleared = { bossPriceOverrides: {}, seasonBossPrices: normalizeSeasonBossPrices() }
      await storeApi.patchSettings(cleared)
      set(cleared)
    },

    setSeasonBossPrices: async (prices: SeasonBossPrices) => {
      const seasonBossPrices = normalizeSeasonBossPrices(prices)
      await storeApi.patchSettings({ seasonBossPrices })
      set({ seasonBossPrices })
    },

    setSolErdaFragmentPrice: async (price: number) => {
      const nextPrice = Number.isFinite(price) && price > 0 ? Math.floor(price) : 0
      const nextHistory = appendSolErdaPriceHistory(
        get().solErdaFragmentPriceHistory,
        get().solErdaFragmentPrice,
        nextPrice
      )
      await storeApi.patchSettings({
        solErdaFragmentPrice: nextPrice,
        solErdaFragmentPriceHistory: nextHistory
      })
      set({ solErdaFragmentPrice: nextPrice, solErdaFragmentPriceHistory: nextHistory })
    },

    removeSolErdaFragmentPriceHistory: async (index: number) => {
      const next = removeSolErdaPriceHistoryAt(
        get().solErdaFragmentPriceHistory,
        index,
        get().solErdaFragmentPrice
      )
      await storeApi.patchSettings({
        solErdaFragmentPrice: next.price,
        solErdaFragmentPriceHistory: next.history
      })
      set({ solErdaFragmentPrice: next.price, solErdaFragmentPriceHistory: next.history })
    },

    setGoalTracking: async (goalAsset: number, startAsset: number, mode = 'reset') => {
      // 이어서 추적할 때는 불러온 목표 시작값을 쓴다 (설정 전체를 다시 읽어 덮어쓰지 않는다)
      const current = get()
      const shouldKeep = mode === 'keep' && !!current.goalStartDate

      const goalStartDate = shouldKeep ? current.goalStartDate : new Date().toISOString()
      const goalStartAsset = shouldKeep ? current.goalStartAsset : startAsset
      await storeApi.patchSettings({
        goalAsset,
        currentAsset: startAsset,
        goalStartAsset,
        goalStartDate
      })
      set({ goalAsset, currentAsset: startAsset, goalStartAsset, goalStartDate })
    },

    setTheme: (theme: ThemeId) => {
      storeTheme(theme)
      set({ theme })
    },

    setCustomPalette: (customPalette: ThemePalette) => {
      storeCustomPalette(customPalette)
      set({ customPalette })
    },

    setCardStyle: (cardStyle: CardStyle) => {
      storeCardStyle(cardStyle)
      set({ cardStyle })
    },

    setThemeCardColors: (theme: ThemeId, colors: SummaryCardColors | null) => {
      const cardColors = { ...get().cardColors }
      if (colors) cardColors[theme] = colors
      else delete cardColors[theme]
      storeCardColors(cardColors)
      set({ cardColors })
    },

    setCycleBarColors: (colors: CycleBarColors) => {
      // 인라인 style로 들어가므로 #rrggbb가 아닌 값은 버린다
      const cycleBarColors = parseCycleBarColors(colors)
      storeCycleBarColors(cycleBarColors)
      set({ cycleBarColors })
    },

    setFont: (font: string | null) => {
      storeFont(font)
      set({ font })
    }
  }
})
