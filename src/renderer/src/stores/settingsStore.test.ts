import { apiCalls, resetFakeWindow, stubApi } from '../test/fakeWindow'
import { beforeEach, describe, expect, it } from 'vitest'
import { useSettingsStore } from './settingsStore'

beforeEach(() => {
  resetFakeWindow()
})

describe('설정 저장', () => {
  /** Main의 계정 공통 유저 프로필 (profiles.json) — 보낸 항목만 합친다 */
  function stubUserProfile(initial = { nickname: '', avatar: '' }): void {
    let saved = { ...initial }
    stubApi('getUserProfile', () => saved)
    stubApi('setUserProfile', (patch) => {
      saved = { ...saved, ...(patch as object) }
      return saved
    })
  }

  it('바뀐 필드만 보내고 설정 전체를 다시 읽어 덮어쓰지 않는다', async () => {
    stubUserProfile()
    await useSettingsStore.getState().setUserProfile({ userNickname: '닉네임' })
    await useSettingsStore.getState().setSeasonBossPrices({
      byBoss: { 메이린: { normal: 1, hard: 2 }, 카이: { normal: 3, hard: 4 } }
    })

    expect(apiCalls.map((call) => call.method)).toEqual(['setUserProfile', 'patchSettings'])
    expect(apiCalls[0].args[0]).toEqual({ nickname: '닉네임' })
    expect(apiCalls[1].args[0]).toEqual({
      seasonBossPrices: {
        byBoss: {
          카이: { normal: 3, hard: 4, extreme: 0 },
          메이린: { normal: 1, hard: 2, extreme: 0 },
          힐데: { normal: 0, hard: 0, extreme: 0 }
        }
      }
    })
  })

  it('프로필은 계정 공통 프로필에 저장한다 — 닉네임과 이미지는 한 요청, 보내지 않은 항목은 그대로', async () => {
    stubUserProfile({ nickname: '이전', avatar: 'data:image/webp;base64,OLD' })

    await useSettingsStore
      .getState()
      .setUserProfile({ userNickname: '새 닉네임', userAvatar: 'data:image/webp;base64,NEW' })
    await useSettingsStore.getState().setUserProfile({ userAvatar: '' })

    expect(apiCalls.map((call) => call.method)).toEqual(['setUserProfile', 'setUserProfile'])
    expect(apiCalls[0].args[0]).toEqual({
      nickname: '새 닉네임',
      avatar: 'data:image/webp;base64,NEW'
    })
    expect(apiCalls[1].args[0]).toEqual({ avatar: '' })
    expect(useSettingsStore.getState().userNickname).toBe('새 닉네임')
    expect(useSettingsStore.getState().userAvatar).toBe('')
  })

  it('불러오기: 프로필은 계정 설정이 아닌 계정 공통 프로필에서 읽는다', async () => {
    stubUserProfile({ nickname: '통합', avatar: 'data:image/webp;base64,U' })
    stubApi('getSettings', () => ({
      hasApiKey: true,
      apiKeyHint: 'abcd',
      userNickname: '계정별(예전)',
      userAvatar: ''
    }))
    await useSettingsStore.getState().load()
    expect(useSettingsStore.getState().userNickname).toBe('통합')
    expect(useSettingsStore.getState().userAvatar).toBe('data:image/webp;base64,U')
    expect(useSettingsStore.getState()).toMatchObject({ hasApiKey: true, apiKeyHint: 'abcd' })
  })

  it('목표를 이어서 추적할 때는 불러온 목표 시작값을 그대로 쓴다', async () => {
    useSettingsStore.setState({ goalStartDate: '2026-09-01T00:00:00.000Z', goalStartAsset: 100 })

    await useSettingsStore.getState().setGoalTracking(1_000, 500, 'keep')

    expect(apiCalls[0].args[0]).toEqual({
      goalAsset: 1_000,
      currentAsset: 500,
      goalStartAsset: 100,
      goalStartDate: '2026-09-01T00:00:00.000Z'
    })
  })

  it('목표를 0으로 저장하면 목표만 지우고 시작일·시작 자산은 그대로 둔다', async () => {
    useSettingsStore.setState({
      goalAsset: 1_000,
      goalStartDate: '2026-09-01T00:00:00.000Z',
      goalStartAsset: 100
    })

    await useSettingsStore.getState().setGoalAsset(0)

    expect(apiCalls.at(-1)?.args[0]).toEqual({ goalAsset: 0 })
    expect(useSettingsStore.getState()).toMatchObject({
      goalAsset: 0,
      goalStartDate: '2026-09-01T00:00:00.000Z',
      goalStartAsset: 100
    })
  })

  it('카드 색 방식을 바꾸면 localStorage에 저장되고 스토어 값이 바뀐다', () => {
    useSettingsStore.getState().setCardStyle('legacy')
    expect(useSettingsStore.getState().cardStyle).toBe('legacy')
    expect(localStorage.getItem('cardStyle')).toBe('legacy')

    useSettingsStore.getState().setCardStyle('new')
    expect(useSettingsStore.getState().cardStyle).toBe('new')
    expect(localStorage.getItem('cardStyle')).toBe('new')
  })

  it('진행 막대 색을 고르면 localStorage에 저장되고, 빈 값이면 지운다', () => {
    useSettingsStore.getState().setCycleBarColors({ weekly: '#ff8800', complete: '#123456' })
    expect(useSettingsStore.getState().cycleBarColors).toEqual({
      weekly: '#ff8800',
      complete: '#123456'
    })
    expect(JSON.parse(localStorage.getItem('cycleBarColors') ?? '{}')).toEqual({
      weekly: '#ff8800',
      complete: '#123456'
    })

    useSettingsStore.getState().setCycleBarColors({})
    expect(useSettingsStore.getState().cycleBarColors).toEqual({})
    expect(localStorage.getItem('cycleBarColors')).toBeNull()
  })

  it('테마별 카드 색을 고르면 그 테마만 바뀌어 localStorage에 저장되고, null이면 지운다', () => {
    const colors = { forecast: '#1f4e79', goal: '#7b2d5b', realized: '#2f6b3a', point: '#5b4a8a' }
    useSettingsStore.setState({ cardColors: {} })
    useSettingsStore.getState().setThemeCardColors('dark', colors)
    useSettingsStore.getState().setThemeCardColors('sage', colors)
    expect(useSettingsStore.getState().cardColors).toEqual({ dark: colors, sage: colors })
    expect(JSON.parse(localStorage.getItem('cardColors') ?? '{}')).toEqual({
      dark: colors,
      sage: colors
    })

    useSettingsStore.getState().setThemeCardColors('dark', null)
    expect(useSettingsStore.getState().cardColors).toEqual({ sage: colors })
    expect(JSON.parse(localStorage.getItem('cardColors') ?? '{}')).toEqual({ sage: colors })
  })
})

describe('직접 넣은 보스 결정 가격', () => {
  const key = '유피테르__노멀'

  function stubLoad(bossPriceOverrides: unknown): void {
    stubApi('getUserProfile', () => ({ nickname: '', avatar: '' }))
    stubApi('getSettings', () => ({ apiKey: '', bossPriceOverrides }))
  }

  it('가격을 넣으면 그때의 앱 기본 가격을 함께 저장하고, 앱 가격과 같은 값이면 지운다', async () => {
    stubLoad({})
    await useSettingsStore.getState().load()
    const { BOSS_MAP } = await import('@shared/bossRegistry')
    const base = BOSS_MAP.get(key)!.price

    await useSettingsStore.getState().setBossPriceOverride(key, base + 100)
    expect(useSettingsStore.getState().bossPriceOverrides).toEqual({
      [key]: { price: base + 100, basePrice: base }
    })
    expect(apiCalls.at(-1)?.args[0]).toEqual({
      bossPriceOverrides: { [key]: { price: base + 100, basePrice: base } }
    })

    await useSettingsStore.getState().setBossPriceOverride(key, base)
    expect(useSettingsStore.getState().bossPriceOverrides).toEqual({})
    expect(apiCalls.at(-1)?.args[0]).toEqual({ bossPriceOverrides: {} })
  })

  it('시즌 보스는 직접 넣을 수 없다 (시즌 가격 설정을 쓴다)', async () => {
    stubLoad({})
    await useSettingsStore.getState().load()
    const before = apiCalls.length
    await useSettingsStore.getState().setBossPriceOverride('메이린__노멀', 5)
    await useSettingsStore.getState().setBossPriceOverride('카이__하드', 5)
    expect(apiCalls.length).toBe(before)
    expect(useSettingsStore.getState().bossPriceOverrides).toEqual({})
  })

  it('모두 앱 가격으로 되돌리면 시즌 보스 가격까지 한 번에 지우고, 넣은 가격이 없으면 저장하지 않는다', async () => {
    stubLoad({})
    await useSettingsStore.getState().load()
    const before = apiCalls.length
    await useSettingsStore.getState().clearBossPriceOverrides()
    expect(apiCalls.length).toBe(before)

    // 시즌 보스 가격만 넣었을 때도 되돌린다
    await useSettingsStore.getState().setSeasonBossPrices({ byBoss: { 힐데: { hard: 5 } } })
    await useSettingsStore.getState().setBossPriceOverride(key, 5)
    await useSettingsStore.getState().clearBossPriceOverrides()
    const empty = { normal: 0, hard: 0, extreme: 0 }
    const cleared = {
      bossPriceOverrides: {},
      seasonBossPrices: { byBoss: { 카이: empty, 메이린: empty, 힐데: empty } }
    }
    expect(useSettingsStore.getState()).toMatchObject(cleared)
    expect(apiCalls.at(-1)?.args[0]).toEqual(cleared)

    await useSettingsStore.getState().setSeasonBossPrices({ byBoss: { 힐데: { hard: 5 } } })
    await useSettingsStore.getState().clearBossPriceOverrides()
    expect(apiCalls.at(-1)?.args[0]).toEqual(cleared)
  })

  it('불러올 때 앱 기본 가격이 바뀐 것은 지우고 저장한다', async () => {
    const { BOSS_MAP } = await import('@shared/bossRegistry')
    const base = BOSS_MAP.get(key)!.price
    const kept = { price: 1, basePrice: BOSS_MAP.get('림보__노멀')!.price }
    stubLoad({ [key]: { price: 5, basePrice: base - 1 }, 림보__노멀: kept })

    await useSettingsStore.getState().load()

    expect(useSettingsStore.getState().bossPriceOverrides).toEqual({ 림보__노멀: kept })
    expect(apiCalls.find((call) => call.method === 'patchSettings')?.args[0]).toEqual({
      bossPriceOverrides: { 림보__노멀: kept }
    })
  })
})

describe('이벤트 본 기록', () => {
  beforeEach(() => {
    useSettingsStore.setState({ eventNotices: { lastSeenNoticeId: null, boardLastSeen: {} } })
  })

  it('더 큰 공지 id일 때만 계정 설정 eventNotices에 저장한다', async () => {
    await useSettingsStore.getState().markEventNoticesSeen(1416)
    await useSettingsStore.getState().markEventNoticesSeen(1411)
    expect(useSettingsStore.getState().eventNotices.lastSeenNoticeId).toBe(1416)
    expect(apiCalls.map((call) => call.method)).toEqual(['patchSettings'])
    expect(apiCalls[0].args[0]).toEqual({
      eventNotices: { lastSeenNoticeId: 1416, boardLastSeen: {} }
    })
  })

  it('공지 탭은 종류마다 따로, 더 큰 id일 때만 저장한다', async () => {
    const store = useSettingsStore.getState()
    await store.markNoticeBoardSeen('update', 816)
    await store.markNoticeBoardSeen('update', 800)
    await store.markNoticeBoardSeen('cashshop', 655)
    expect(useSettingsStore.getState().eventNotices.boardLastSeen).toEqual({
      update: 816,
      cashshop: 655
    })
    expect(apiCalls).toHaveLength(2)
  })

  it('불러올 때 잘못된 값은 버린다', async () => {
    stubApi('getUserProfile', () => ({ nickname: '', avatar: '' }))
    stubApi('getSettings', () => ({
      hasApiKey: true,
      apiKeyHint: '',
      eventNotices: {
        lastSeenNoticeId: -1,
        boardLastSeen: { update: 816, notice: 'x', toString: 3 }
      }
    }))
    await useSettingsStore.getState().load()
    expect(useSettingsStore.getState().eventNotices).toEqual({
      lastSeenNoticeId: null,
      boardLastSeen: { update: 816 }
    })
  })
})

describe('메이플 ID 이름', () => {
  beforeEach(() => {
    useSettingsStore.setState({ mapleIdNames: {} })
  })

  it('앞뒤 공백을 떼고 12자까지 저장하며, 같은 이름이면 다시 저장하지 않는다', async () => {
    await useSettingsStore.getState().setMapleIdName('m:main', '  본계정이름이아주길어서잘림  ')
    await useSettingsStore.getState().setMapleIdName('m:main', '본계정이름이아주길어서잘')
    expect(useSettingsStore.getState().mapleIdNames).toEqual({
      'm:main': '본계정이름이아주길어서잘'
    })
    expect(apiCalls.map((call) => call.method)).toEqual(['patchSettings'])
    expect(apiCalls[0].args[0]).toEqual({ mapleIdNames: { 'm:main': '본계정이름이아주길어서잘' } })
  })

  it('비우면 지워 대표 캐릭터 이름으로 돌아가고, 다른 ID 이름은 그대로 둔다', async () => {
    useSettingsStore.setState({ mapleIdNames: { 'm:main': '본계정', 'm:side': '부계정' } })
    await useSettingsStore.getState().setMapleIdName('m:main', '   ')
    expect(useSettingsStore.getState().mapleIdNames).toEqual({ 'm:side': '부계정' })
    expect(apiCalls[0].args[0]).toEqual({ mapleIdNames: { 'm:side': '부계정' } })
  })

  it('불러올 때 문자열이 아니거나 빈 이름은 버린다', async () => {
    stubApi('getUserProfile', () => ({ nickname: '', avatar: '' }))
    stubApi('getSettings', () => ({
      hasApiKey: false,
      apiKeyHint: '',
      mapleIdNames: { 'm:main': ' 본계정 ', 'm:side': '  ', 'm:bad': 3 }
    }))
    await useSettingsStore.getState().load()
    expect(useSettingsStore.getState().mapleIdNames).toEqual({ 'm:main': '본계정' })
  })
})

describe('주간 결정 제한 줄 이름', () => {
  it('같은 메이플 ID라도 줄마다 따로 저장하고, 비우면 그 줄만 지운다', async () => {
    useSettingsStore.setState({ crystalLimitNames: {} })
    const { setCrystalLimitName } = useSettingsStore.getState()
    await setCrystalLimitName('maple:m:main', ' 엘리 ')
    await setCrystalLimitName('maple:m:main|world:챌린저스2', '챌섭')
    await setCrystalLimitName('maple:m:main|world:챌린저스2', '챌섭')
    expect(apiCalls.map((call) => call.args[0])).toEqual([
      { crystalLimitNames: { 'maple:m:main': '엘리' } },
      { crystalLimitNames: { 'maple:m:main': '엘리', 'maple:m:main|world:챌린저스2': '챌섭' } }
    ])
    await setCrystalLimitName('maple:m:main', ' ')
    expect(useSettingsStore.getState().crystalLimitNames).toEqual({
      'maple:m:main|world:챌린저스2': '챌섭'
    })
  })

  it('저장한 이름을 불러오고 잘못된 값은 버린다', async () => {
    stubApi('getUserProfile', () => ({ nickname: '', avatar: '' }))
    stubApi('getSettings', () => ({
      hasApiKey: false,
      apiKeyHint: '',
      crystalLimitNames: { 'maple:m:main': '엘리', 'world:스카니아': 3 }
    }))
    await useSettingsStore.getState().load()
    expect(useSettingsStore.getState().crystalLimitNames).toEqual({ 'maple:m:main': '엘리' })
  })
})

describe('만든 가계부 카테고리', () => {
  beforeEach(() => {
    useSettingsStore.setState({ ledgerCategories: { income: [], expense: [] } })
  })

  it('만들기·이름 바꾸기·지우기를 설정에 저장하고, 쓸 수 없는 이름이면 저장하지 않는다', async () => {
    const store = useSettingsStore.getState()
    expect(await store.addLedgerCategory('income', ' 레이드 보상 ')).toBe(true)
    expect(await store.addLedgerCategory('income', '사냥')).toBe(false)
    expect(
      await useSettingsStore.getState().renameLedgerCategory('income', '레이드 보상', '레이드')
    ).toBe(true)
    expect(await useSettingsStore.getState().removeLedgerCategory('expense', '레이드')).toBe(false)
    expect(useSettingsStore.getState().ledgerCategories).toEqual({
      income: ['레이드'],
      expense: []
    })
    expect(apiCalls.map((call) => call.args[0])).toEqual([
      { ledgerCategories: { income: ['레이드 보상'], expense: [] } },
      { ledgerCategories: { income: ['레이드'], expense: [] } }
    ])
    expect(await useSettingsStore.getState().removeLedgerCategory('income', '레이드')).toBe(true)
    expect(useSettingsStore.getState().ledgerCategories).toEqual({ income: [], expense: [] })
  })

  it('불러올 때 잘못된 값은 버린다', async () => {
    stubApi('getUserProfile', () => ({ nickname: '', avatar: '' }))
    stubApi('getSettings', () => ({
      hasApiKey: false,
      apiKeyHint: '',
      ledgerCategories: { income: ['레이드 보상', '사냥', 7], expense: null }
    }))
    await useSettingsStore.getState().load()
    expect(useSettingsStore.getState().ledgerCategories).toEqual({
      income: ['레이드 보상'],
      expense: []
    })
  })
})

describe('솔 에르다 조각 시세 이력', () => {
  beforeEach(() => {
    useSettingsStore.setState({ solErdaFragmentPrice: 0, solErdaFragmentPriceHistory: [] })
  })

  it('시세를 바꾸면 이력을 누적하고, 기존 시세만 있던 상태면 이전 시세를 1분 전 점으로 먼저 남긴다', async () => {
    useSettingsStore.setState({ solErdaFragmentPrice: 4_500_000, solErdaFragmentPriceHistory: [] })

    await useSettingsStore.getState().setSolErdaFragmentPrice(5_000_000)

    const history1 = useSettingsStore.getState().solErdaFragmentPriceHistory
    expect(history1).toHaveLength(2)
    expect(history1[0].price).toBe(4_500_000)
    expect(history1[1].price).toBe(5_000_000)
    expect(Date.parse(history1[1].date) - Date.parse(history1[0].date)).toBe(60_000)
    expect(apiCalls.at(-1)?.args[0]).toEqual({
      solErdaFragmentPrice: 5_000_000,
      solErdaFragmentPriceHistory: history1
    })

    // 같은 가격으로 다시 저장하면 중복 이력을 추가하지 않는다
    await useSettingsStore.getState().setSolErdaFragmentPrice(5_000_000)
    expect(useSettingsStore.getState().solErdaFragmentPriceHistory).toHaveLength(2)
  })

  it('최신 시세 이력을 삭제하면 직전 시세로 되돌리고, 과거 이력을 삭제하면 현재 시세를 유지한다', async () => {
    const history = [
      { price: 4_000_000, date: '2026-11-01T00:00:00.000Z' },
      { price: 4_500_000, date: '2026-11-10T00:00:00.000Z' },
      { price: 5_000_000, date: '2026-11-20T00:00:00.000Z' }
    ]
    useSettingsStore.setState({
      solErdaFragmentPrice: 5_000_000,
      solErdaFragmentPriceHistory: history
    })

    await useSettingsStore.getState().removeSolErdaFragmentPriceHistory(0)
    expect(useSettingsStore.getState().solErdaFragmentPrice).toBe(5_000_000)
    expect(useSettingsStore.getState().solErdaFragmentPriceHistory).toEqual(history.slice(1))

    await useSettingsStore.getState().removeSolErdaFragmentPriceHistory(1)
    expect(useSettingsStore.getState().solErdaFragmentPrice).toBe(4_500_000)
    expect(useSettingsStore.getState().solErdaFragmentPriceHistory).toEqual([history[1]])
  })

  it('불러올 때 잘못된 시세 이력을 거르고 시간순으로 정렬한다', async () => {
    stubApi('getUserProfile', () => ({ nickname: '', avatar: '' }))
    stubApi('getSettings', () => ({
      hasApiKey: false,
      apiKeyHint: '',
      solErdaFragmentPrice: 5_200_000,
      solErdaFragmentPriceHistory: [
        { price: 5_200_000, date: '2026-11-20T00:00:00.000Z' },
        { price: -1, date: '2026-11-15T00:00:00.000Z' },
        { price: 4_800_000, date: '2026-11-10T00:00:00.000Z' }
      ]
    }))

    await useSettingsStore.getState().load()

    expect(useSettingsStore.getState().solErdaFragmentPrice).toBe(5_200_000)
    expect(useSettingsStore.getState().solErdaFragmentPriceHistory).toEqual([
      { price: 4_800_000, date: '2026-11-10T00:00:00.000Z' },
      { price: 5_200_000, date: '2026-11-20T00:00:00.000Z' }
    ])
  })
})

describe('가계부 프리셋', () => {
  beforeEach(() => {
    useSettingsStore.setState({ ledgerPresets: [] })
  })

  it('프리셋 추가·수정·카테고리 일괄 변경·삭제를 설정에 저장한다', async () => {
    const added = await useSettingsStore.getState().addLedgerPreset({
      name: ' 도핑 구매 ',
      type: 'expense',
      category: '코인샵',
      amount: 5_000_000,
      description: '반빨별'
    })
    expect(added).toMatchObject({
      name: '도핑 구매',
      type: 'expense',
      category: '코인샵',
      amount: 5_000_000,
      description: '반빨별'
    })
    expect(useSettingsStore.getState().ledgerPresets).toHaveLength(1)

    // 중복 이름이면 저장하지 않고 null을 반환한다
    expect(
      await useSettingsStore.getState().addLedgerPreset({
        name: '도핑 구매',
        type: 'income',
        category: '기타',
        amount: 1_000
      })
    ).toBeNull()

    expect(
      await useSettingsStore.getState().updateLedgerPreset(added!.id, {
        name: '도핑 세트',
        type: 'expense',
        category: '코인샵',
        amount: 8_000_000
      })
    ).toBe(true)
    expect(useSettingsStore.getState().ledgerPresets[0]).toMatchObject({
      name: '도핑 세트',
      amount: 8_000_000
    })

    expect(
      await useSettingsStore.getState().replaceLedgerPresetCategory('expense', '코인샵', '기타')
    ).toBe(true)
    expect(useSettingsStore.getState().ledgerPresets[0].category).toBe('기타')
    expect(
      await useSettingsStore.getState().replaceLedgerPresetCategory('income', '코인샵', '기타')
    ).toBe(false)

    expect(await useSettingsStore.getState().removeLedgerPreset(added!.id)).toBe(true)
    expect(useSettingsStore.getState().ledgerPresets).toEqual([])
    expect(apiCalls.filter((call) => call.method === 'patchSettings')).toHaveLength(4)
  })

  it('불러올 때 잘못된 프리셋과 레거시 카테고리를 정리한다', async () => {
    stubApi('getUserProfile', () => ({ nickname: '', avatar: '' }))
    stubApi('getSettings', () => ({
      hasApiKey: false,
      apiKeyHint: '',
      ledgerPresets: [
        {
          id: 'p1',
          name: '조각 구매',
          type: 'expense',
          category: '스킬코어 강화',
          amount: 12_000_000
        },
        { id: '', name: '잘못됨', type: 'income', category: '사냥', amount: 100 }
      ]
    }))

    await useSettingsStore.getState().load()

    expect(useSettingsStore.getState().ledgerPresets).toEqual([
      {
        id: 'p1',
        name: '조각 구매',
        type: 'expense',
        category: '솔 에르다 조각 구매',
        amount: 12_000_000
      }
    ])
  })
})

describe('큐브 가격 설정', () => {
  beforeEach(() => {
    useSettingsStore.setState({ cubePrices: {} })
  })

  it('정규화된 큐브 가격 맵을 저장하고, 같은 값이면 다시 저장하지 않는다', async () => {
    await useSettingsStore.getState().setCubePrices({
      ' 블랙 큐브 ': 50_000_000.9,
      '레드 큐브': 0,
      '펄스 인핸서': 1_000_000
    })
    expect(useSettingsStore.getState().cubePrices).toEqual({ '블랙 큐브': 50_000_000 })
    expect(apiCalls.map((call) => call.method)).toEqual(['patchSettings'])
    expect(apiCalls[0].args[0]).toEqual({ cubePrices: { '블랙 큐브': 50_000_000 } })

    await useSettingsStore.getState().setCubePrices({ '블랙 큐브': 50_000_000 })
    expect(apiCalls).toHaveLength(1)
  })

  it('불러올 때 잘못된 큐브 가격을 거른다', async () => {
    stubApi('getUserProfile', () => ({ nickname: '', avatar: '' }))
    stubApi('getSettings', () => ({
      hasApiKey: false,
      apiKeyHint: '',
      cubePrices: {
        '화이트 에디셔널 큐브': 35_000_000,
        '명장의 큐브': -10,
        '펄스 인핸서': 500_000
      }
    }))

    await useSettingsStore.getState().load()

    expect(useSettingsStore.getState().cubePrices).toEqual({
      '화이트 에디셔널 큐브': 35_000_000
    })
  })
})
