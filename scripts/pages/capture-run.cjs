const { app, BrowserWindow, session } = require('electron')
const fs = require('node:fs')
const path = require('node:path')
const mock = require('./mock-data.cjs')

const REPO = path.resolve(__dirname, '../..')
const OUTPUT = path.join(__dirname, '.output')
const SHOTS = process.env.CAPTURE_SHOTS_DIR || path.join(OUTPUT, 'screenshots')
const USER_DATA = path.join(OUTPUT, 'userdata')
const APP_DATA = path.join(USER_DATA, 'dev')
const NEXON_API = 'https://open.api.nexon.com/'

fs.mkdirSync(SHOTS, { recursive: true })
fs.mkdirSync(APP_DATA, { recursive: true })
app.setPath('userData', USER_DATA)

const now = new Date()
const clearIso = new Date(now.getTime() - 2 * 60 * 60 * 1000).toISOString()
const kstNow = new Date(now.getTime() + 9 * 60 * 60 * 1000)
const todayKst = kstNow.toISOString().slice(0, 10)
const dayOfWeek = kstNow.getUTCDay()
const daysSinceThu = (dayOfWeek - 4 + 7) % 7
const weekStartKst = new Date(kstNow.getTime() - daysSinceThu * 24 * 60 * 60 * 1000)
const currentWeekKey = weekStartKst.toISOString().slice(0, 10)
const lastWeeklyResetIso = new Date(`${currentWeekKey}T00:00:05+09:00`).toISOString()
const lastDailyResetIso = new Date(`${todayKst}T00:00:05+09:00`).toISOString()
const lastMonthlyResetIso = new Date(`${todayKst.slice(0, 7)}-01T00:00:05+09:00`).toISOString()

const characters = mock.buildCharacters(clearIso)
const noticeMocks = mock.buildNoticeMocks(now.getTime())

const DROP_ITEMS = [
  {
    id: 'drop-1',
    name: '몽환의 벨트',
    price: 1_850_000_000,
    updatedAt: clearIso,
    priceHistory: [
      { price: 2_100_000_000, date: '2026-09-05T12:00:00.000Z' },
      { price: 1_980_000_000, date: '2026-09-20T12:00:00.000Z' },
      { price: 1_920_000_000, date: '2026-10-08T12:00:00.000Z' },
      { price: 1_890_000_000, date: '2026-10-22T12:00:00.000Z' },
      { price: 1_850_000_000, date: clearIso }
    ]
  },
  {
    id: 'drop-2',
    name: '루즈 컨트롤 머신 마크',
    price: 1_420_000_000,
    updatedAt: clearIso,
    priceHistory: [
      { price: 1_600_000_000, date: '2026-09-10T12:00:00.000Z' },
      { price: 1_510_000_000, date: '2026-10-02T12:00:00.000Z' },
      { price: 1_460_000_000, date: '2026-10-18T12:00:00.000Z' },
      { price: 1_420_000_000, date: clearIso }
    ]
  },
  {
    id: 'drop-3',
    name: '마력이 깃든 안대',
    price: 3_600_000_000,
    updatedAt: clearIso,
    priceHistory: [
      { price: 3_950_000_000, date: '2026-09-01T12:00:00.000Z' },
      { price: 3_820_000_000, date: '2026-09-18T12:00:00.000Z' },
      { price: 3_750_000_000, date: '2026-10-04T12:00:00.000Z' },
      { price: 3_680_000_000, date: '2026-10-19T12:00:00.000Z' },
      { price: 3_600_000_000, date: clearIso }
    ]
  },
  {
    id: 'drop-4',
    name: '거대한 공포',
    price: 2_950_000_000,
    updatedAt: clearIso,
    priceHistory: [
      { price: 3_200_000_000, date: '2026-09-12T12:00:00.000Z' },
      { price: 3_080_000_000, date: '2026-10-05T12:00:00.000Z' },
      { price: 2_950_000_000, date: clearIso }
    ]
  },
  { id: 'drop-5', name: '고통의 근원', price: 1_900_000_000, updatedAt: clearIso },
  { id: 'drop-6', name: '커맨더 포스 이어링', price: 2_400_000_000, updatedAt: clearIso },
  { id: 'drop-7', name: '저주받은 마도서 선택 상자', price: 3_200_000_000, updatedAt: clearIso },
  { id: 'drop-8', name: '컨티뉴어스 링 Lv.4', price: 4_800_000_000, updatedAt: clearIso },
  { id: 'drop-9', name: '창세의 뱃지', price: 12_500_000_000, updatedAt: clearIso },
  { id: 'drop-10', name: '소울 에테르', price: 2_100_000_000, updatedAt: clearIso }
]

const DROP_RECORDS = [
  {
    id: 'dr-1',
    weekKey: currentWeekKey,
    characterId: 'char-hero-1',
    worldName: '스카니아',
    dropItemId: 'drop-3',
    dropItemName: '마력이 깃든 안대',
    quantity: 1,
    snapshotPrice: 1_710_000_000,
    salePrice: 3_600_000_000,
    feeRate: 0.05,
    partySize: 2,
    memo: '하드 데미안 2인 분배',
    recordedAt: clearIso
  },
  {
    id: 'dr-2',
    weekKey: currentWeekKey,
    characterId: 'char-hero-1',
    worldName: '스카니아',
    dropItemId: 'drop-8',
    dropItemName: '컨티뉴어스 링 Lv.4',
    quantity: 1,
    snapshotPrice: 4_560_000_000,
    salePrice: 4_800_000_000,
    feeRate: 0.05,
    partySize: 1,
    memo: '익스트림 세렌 보상 상자',
    recordedAt: clearIso
  },
  {
    id: 'dr-3',
    weekKey: currentWeekKey,
    characterId: 'char-bishop-2',
    worldName: '스카니아',
    dropItemId: 'drop-1',
    dropItemName: '몽환의 벨트',
    quantity: 1,
    snapshotPrice: 1_757_500_000,
    salePrice: 1_850_000_000,
    feeRate: 0.05,
    partySize: 1,
    memo: '하드 루시드 솔플',
    recordedAt: clearIso
  }
]

const DROP_STORAGE = [
  {
    id: 'ds-1',
    characterId: 'char-hero-1',
    worldName: '스카니아',
    dropItemId: 'drop-4',
    dropItemName: '거대한 공포',
    partySize: 2,
    memo: '카오스 더스크 2인 파티 드롭',
    acquiredAt: clearIso,
    weekKey: currentWeekKey
  },
  {
    id: 'ds-2',
    characterId: 'char-bishop-2',
    worldName: '스카니아',
    dropItemId: 'drop-5',
    dropItemName: '고통의 근원',
    partySize: 1,
    memo: '하드 진 힐라 솔플 획득',
    acquiredAt: clearIso,
    weekKey: currentWeekKey
  },
  {
    id: 'ds-3',
    characterId: 'char-hero-1',
    worldName: '스카니아',
    dropItemId: 'drop-6',
    dropItemName: '커맨더 포스 이어링',
    partySize: 1,
    memo: '하드 듄켈 솔플 드롭',
    acquiredAt: clearIso,
    weekKey: currentWeekKey
  },
  {
    id: 'ds-4',
    characterId: 'char-nl-3',
    worldName: '루나',
    dropItemId: 'drop-7',
    dropItemName: '저주받은 마도서 선택 상자',
    partySize: 1,
    memo: '하드 윌 솔플 획득',
    acquiredAt: clearIso,
    weekKey: currentWeekKey
  }
]

function buildIncomeHistoryAndActivity() {
  const WEEK_MS = 7 * 24 * 60 * 60 * 1000
  const DAY_MS = 24 * 60 * 60 * 1000
  const baseWeekStart = new Date(`${currentWeekKey}T00:00:00+09:00`).getTime()
  const incomeHistory = []
  const ledgerEntries = []
  const potionSessionEntries = []

  for (let w = 16; w >= 1; w -= 1) {
    const startMs = baseWeekStart - w * WEEK_MS
    const endMs = startMs + 6 * DAY_MS
    const wk = new Date(startMs + 9 * 3600 * 1000).toISOString().slice(0, 10)
    const we = new Date(endMs + 9 * 3600 * 1000).toISOString().slice(0, 10)
    const charIncomes = [
      {
        characterId: 'char-hero-1',
        characterName: '캐릭터A',
        crystalIncome: 3_450_000_000,
        weeklyBossIncome: 2_950_000_000,
        monthlyBossIncome: w % 4 === 0 ? 500_000_000 : 0
      },
      {
        characterId: 'char-bishop-2',
        characterName: '캐릭터B',
        crystalIncome: 1_920_000_000,
        weeklyBossIncome: 1_920_000_000,
        monthlyBossIncome: 0
      },
      {
        characterId: 'char-nl-3',
        characterName: '캐릭터C',
        crystalIncome: 1_650_000_000,
        weeklyBossIncome: 1_650_000_000,
        monthlyBossIncome: 0
      },
      {
        characterId: 'char-adele-4',
        characterName: '캐릭터D',
        crystalIncome: 1_480_000_000,
        weeklyBossIncome: 1_480_000_000,
        monthlyBossIncome: 0
      }
    ]
    const crystalIncome = charIncomes.reduce((s, c) => s + c.crystalIncome, 0)
    const hasDrop = w % 2 === 0
    const dropIncome = hasDrop ? (w % 4 === 0 ? 3_420_000_000 : 1_757_500_000) : 0
    const ledgerNet = w % 5 === 0 ? -1_200_000_000 : 850_000_000

    const bossIncomes = [
      {
        characterId: 'char-hero-1',
        characterName: '캐릭터A',
        worldName: '스카니아',
        bossKey: '림보__노멀',
        partySize: 2,
        income: 600_000_000,
        clearedAt: new Date(startMs + 0.5 * DAY_MS).toISOString()
      },
      {
        characterId: 'char-hero-1',
        characterName: '캐릭터A',
        worldName: '스카니아',
        bossKey: '카링__노멀',
        partySize: 1,
        income: 595_000_000,
        clearedAt: new Date(startMs + 0.55 * DAY_MS).toISOString()
      },
      {
        characterId: 'char-bishop-2',
        characterName: '캐릭터B',
        worldName: '스카니아',
        bossKey: '감시자 칼로스__카오스',
        partySize: 1,
        income: 600_000_000,
        clearedAt: new Date(startMs + 0.6 * DAY_MS).toISOString()
      },
      {
        characterId: 'char-nl-3',
        characterName: '캐릭터C',
        worldName: '루나',
        bossKey: '선택받은 세렌__하드',
        partySize: 1,
        income: 196_000_000,
        clearedAt: new Date(startMs + 1.5 * DAY_MS).toISOString()
      },
      {
        characterId: 'char-adele-4',
        characterName: '캐릭터D',
        worldName: '스카니아',
        bossKey: '선택받은 세렌__하드',
        partySize: 1,
        income: 196_000_000,
        clearedAt: new Date(startMs + 1.6 * DAY_MS).toISOString()
      },
      {
        characterId: 'char-hero-1',
        characterName: '캐릭터A',
        worldName: '스카니아',
        bossKey: '스우__익스트림',
        partySize: 1,
        income: 676_000_000,
        clearedAt: new Date(startMs + 2.5 * DAY_MS).toISOString()
      },
      {
        characterId: 'char-bishop-2',
        characterName: '캐릭터B',
        worldName: '스카니아',
        bossKey: '진 힐라__하드',
        partySize: 1,
        income: 112_500_000,
        clearedAt: new Date(startMs + 2.6 * DAY_MS).toISOString()
      },
      {
        characterId: 'char-nl-3',
        characterName: '캐릭터C',
        worldName: '루나',
        bossKey: '감시자 칼로스__노멀',
        partySize: 1,
        income: 300_000_000,
        clearedAt: new Date(startMs + 3.5 * DAY_MS).toISOString()
      },
      {
        characterId: 'char-adele-4',
        characterName: '캐릭터D',
        worldName: '스카니아',
        bossKey: '카링__이지',
        partySize: 1,
        income: 380_000_000,
        clearedAt: new Date(startMs + 3.6 * DAY_MS).toISOString()
      },
      {
        characterId: 'char-hero-1',
        characterName: '캐릭터A',
        worldName: '스카니아',
        bossKey: '발드릭스__노멀',
        partySize: 2,
        income: 600_000_000,
        clearedAt: new Date(startMs + 5.5 * DAY_MS).toISOString()
      }
    ]

    incomeHistory.push({
      id: `hist-${wk}`,
      weekKey: wk,
      weekEnd: we,
      crystalIncome,
      weeklyBossIncome: crystalIncome - (w % 4 === 0 ? 500_000_000 : 0),
      monthlyBossIncome: w % 4 === 0 ? 500_000_000 : 0,
      dropIncome,
      ledgerNet,
      characterIncomes: charIncomes,
      bossIncomes,
      dropItems: hasDrop
        ? [
            {
              dropItemId: w % 4 === 0 ? 'drop-3' : 'drop-1',
              dropItemName: w % 4 === 0 ? '마력이 깃든 안대' : '몽환의 벨트',
              characterId: 'char-hero-1',
              worldName: '스카니아',
              quantity: 1,
              totalPrice: dropIncome,
              salePrice: Math.round(dropIncome / 0.95),
              feeRate: 0.05,
              partySize: 1,
              recordedAt: new Date(startMs + 2.5 * DAY_MS).toISOString()
            }
          ]
        : []
    })
  }

  // 이번 달(11월 1일~2일)과 지난 달(10월)에 가계부 및 사냥 기록을 고르게 배치해 수입/지출 파이차트와 달력이 모두 풍성하게 보이게 한다
  const recentLedger = [
    [
      'income',
      '아이템 판매',
      3_230_000_000,
      '에테르넬 방어구 노작 경매장 판매',
      'char-hero-1',
      0.1
    ],
    [
      'expense',
      '스타포스 강화',
      1_850_000_000,
      '에테르넬 나이트숄더 22성 달성',
      'char-hero-1',
      0.2
    ],
    ['income', '사냥', 680_000_000, '탈라하트 2재획 메소 정산', 'char-hero-1', 0.4],
    [
      'expense',
      '잠재능력 재설정',
      960_000_000,
      '장갑 크공장 화이트 에디셔널 재설정',
      'char-hero-1',
      0.6
    ],
    [
      'income',
      '아이템 판매',
      1_425_000_000,
      '주간 보스 반지 상자 및 결정 정산',
      'char-bishop-2',
      0.8
    ],
    [
      'expense',
      '심볼 업그레이드',
      380_000_000,
      '탈라하트 어센틱심볼 Lv.9 업그레이드',
      'char-hero-1',
      1.1
    ],
    ['income', '사냥', 520_000_000, '카르시온 소재비 사냥 수입', 'char-nl-3', 1.3],
    ['income', '기타 수입', 450_000_000, '주간 에픽 던전 주화 판매', 'char-adele-4', 3.0],
    ['expense', '아이템 구매', 2_400_000_000, '연마석 및 세공 재료 구매', 'char-hero-1', 4.0],
    ['income', '아이템 판매', 2_850_000_000, '거대한 공포 경매장 판매 정산', 'char-bishop-2', 7.0],
    [
      'expense',
      '스타포스 강화',
      1_420_000_000,
      '칠흑 장신구 22성 스타포스 강화',
      'char-hero-1',
      11.0
    ],
    ['income', '사냥', 640_000_000, '탈라하트 주말 소재비 사냥 정산', 'char-hero-1', 15.0],
    ['income', '보스 분배금', 1_750_000_000, '익스트림 세렌 2인 파티 분배금', 'char-hero-1', 19.0],
    ['expense', '잠재능력 재설정', 880_000_000, '엠블렘 에디셔널 재설정', 'char-nl-3', 23.0],
    ['income', '아이템 판매', 1_900_000_000, '여명의 보스 장신구 판매', 'char-adele-4', 27.0],
    ['income', '사냥', 590_000_000, '카르시온 2재획 메소 및 조각 판매', 'char-bishop-2', 31.0]
  ]
  recentLedger.forEach(([type, category, amount, description, characterId, daysAgo], idx) => {
    const dt = new Date(now.getTime() - daysAgo * DAY_MS).toISOString()
    ledgerEntries.push({
      id: `led-${idx}`,
      type,
      category,
      amount,
      description,
      characterId,
      worldName: characterId === 'char-nl-3' ? '루나' : '스카니아',
      date: dt
    })
  })

  const recentHunting = [
    ['char-hero-1', 120, 685_000_000, 64, '탈라하트 고대신의 성소 1재획 (경쿠+재획비)', 0.1],
    ['char-bishop-2', 120, 590_000_000, 52, '카르시온 숨결이 닿는 곳 1재획', 0.4],
    ['char-nl-3', 90, 465_000_000, 40, '아르테리아 상층 사냥 세션', 0.8],
    ['char-adele-4', 60, 295_000_000, 26, '도원경 사냥 일일 퀘스트 병행', 1.1],
    ['char-hero-1', 120, 710_000_000, 68, '탈라하트 주말 버닝 필드 1재획', 1.3]
  ]
  recentHunting.forEach(
    ([characterId, durationMinutes, mesoEarned, solErdaFragmentCount, memo, daysAgo], idx) => {
      const dt = new Date(now.getTime() - daysAgo * DAY_MS).toISOString()
      potionSessionEntries.push({
        id: `hunt-${idx}`,
        characterId,
        worldName: characterId === 'char-nl-3' ? '루나' : '스카니아',
        durationMinutes,
        mesoEarned,
        solErdaFragmentCount,
        date: dt,
        memo
      })
    }
  )

  return { incomeHistory, ledgerEntries, potionSessionEntries }
}

function seedAppData() {
  const { incomeHistory, ledgerEntries, potionSessionEntries } = buildIncomeHistoryAndActivity()
  const Database = require(path.join(REPO, 'node_modules/better-sqlite3'))
  const db = new Database(path.join(APP_DATA, 'app-data.dev.db'))
  db.exec(`
    CREATE TABLE IF NOT EXISTS app_state (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL,
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `)
  const put = db.prepare('INSERT OR REPLACE INTO app_state (key, value) VALUES (?, ?)')
  put.run('characters', JSON.stringify(characters))
  put.run('dropItems', JSON.stringify(DROP_ITEMS))
  put.run('dropRecords', JSON.stringify(DROP_RECORDS))
  put.run('dropStorage', JSON.stringify(DROP_STORAGE))
  put.run('incomeHistory', JSON.stringify(incomeHistory))
  put.run('ledgerEntries', JSON.stringify(ledgerEntries))
  put.run('potionSessionEntries', JSON.stringify(potionSessionEntries))
  put.run('notesData', JSON.stringify(mock.buildNotesData(now.getTime(), characters)))
  put.run(
    'settings',
    JSON.stringify({
      apiKey: 'live_nxopen_sample_key_for_user_guide_preview',
      goalAsset: 500_000_000_000,
      currentAsset: 312_500_000_000,
      goalStartAsset: 185_000_000_000,
      goalStartDate: '2026-08-01T00:00:00.000Z',
      cashPerHundredMillionWon: 1950,
      solErdaFragmentPrice: 4_500_000,
      seasonBossPrices: {
        byBoss: {
          메이린: { normal: 500_000_000, hard: 1_500_000_000 },
          카이: { normal: 400_000_000, hard: 1_200_000_000 }
        }
      },
      eventNotices: {
        lastSeenNoticeId: 9004,
        boardLastSeen: { notice: 1004, update: 2004, cashshop: 3004 }
      }
    })
  )
  put.run(
    'resetTimestamps',
    JSON.stringify({
      lastDailyReset: lastDailyResetIso,
      lastWeeklyReset: lastWeeklyResetIso,
      lastMonthlyReset: lastMonthlyResetIso
    })
  )
  put.run(
    'bossPresets',
    JSON.stringify([
      {
        id: 'preset-custom-1',
        name: '본캐 주간 12보스 + 익스 검마',
        createdAt: clearIso,
        bosses: characters[0].bosses.map((b) => ({ bossKey: b.bossKey, partySize: b.partySize }))
      },
      {
        id: 'preset-custom-2',
        name: '부캐 하세칼카 12보스 솔플',
        createdAt: clearIso,
        bosses: characters[1].bosses.map((b) => ({ bossKey: b.bossKey, partySize: b.partySize }))
      }
    ])
  )
  db.close()

  const subDb = new Database(path.join(APP_DATA, 'app-data.profile-subaccount01.dev.db'))
  subDb.exec(`
    CREATE TABLE IF NOT EXISTS app_state (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL,
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `)
  const putSub = subDb.prepare('INSERT OR REPLACE INTO app_state (key, value) VALUES (?, ?)')
  putSub.run('characters', JSON.stringify(characters.slice(0, 2)))
  putSub.run('settings', JSON.stringify({ apiKey: 'live_nxopen_sub_key' }))
  subDb.close()

  const unlockedIds = [
    'attendance-streak-3',
    'attendance-streak-7',
    'attendance-streak-14',
    'attendance-total-1',
    'attendance-total-7',
    'attendance-total-14',
    'attendance-total-30',
    'account-level-2',
    'account-level-5',
    'account-level-10',
    'account-level-15',
    'account-level-20',
    'account-level-25',
    'account-level-30',
    'account-level-40',
    'account-level-50',
    'account-level-60',
    'account-level-70',
    'boss-검은 마법사__하드',
    'boss-검은 마법사__익스트림',
    'boss-선택받은 세렌__하드',
    'boss-선택받은 세렌__익스트림',
    'boss-감시자 칼로스__노멀',
    'boss-감시자 칼로스__카오스',
    'boss-카링__이지',
    'boss-카링__노멀',
    'boss-최초의 대적자__노멀',
    'boss-최초의 대적자__하드',
    'boss-림보__노멀',
    'boss-발드릭스__노멀',
    'boss-스우__하드',
    'boss-스우__익스트림',
    'boss-데미안__하드',
    'boss-루시드__하드',
    'boss-윌__하드',
    'boss-더스크__카오스',
    'boss-진 힐라__하드',
    'boss-듄켈__하드',
    'boss-벨로나__노멀'
  ]
  const achievementsMap = Object.fromEntries(unlockedIds.map((id) => [id, clearIso]))

  const profilesData = {
    version: 1,
    activeProfileId: 'default',
    user: {
      nickname: '캐릭터A',
      avatarDataUrl: mock.AVATARS.hero
    },
    profiles: [
      { id: 'default', label: '본캐 계정 (스카니아)', createdAt: clearIso, updatedAt: clearIso },
      {
        id: 'subaccount01',
        label: '부캐 계정 (챌린저스)',
        createdAt: clearIso,
        updatedAt: clearIso
      }
    ],
    progress: {
      totalXp: 64200,
      lastAttendanceDate: todayKst,
      streak: 18,
      bestStreak: 32,
      attendanceDays: 64,
      attendanceWeekKey: currentWeekKey,
      weekAttendanceDays: 4,
      selectedPetId: 'scuba-pepe',
      selectedTownId: 'aquarium',
      petEnabled: true,
      townEnabled: true,
      selectedPillSkinId: 'starlight',
      selectedTitleId: 'account-level-25',
      achievements: achievementsMap,
      quests: {
        dayKey: todayKst,
        dailyDone: ['daily-boss', 'daily-arcane-quest', 'daily-hunt'],
        dayActions: ['boss', 'arcaneDaily', 'hunt', 'record'],
        weekKey: currentWeekKey,
        weeklyDone: ['weekly-epic-dungeon', 'weekly-guild', 'weekly-mulung'],
        weekActionDays: { boss: 4, record: 3, hunt: 3, arcaneDaily: 4, monsterPark: 4 },
        weekFullDays: 3,
        totalFullDays: 24,
        totalCompleted: 142
      }
    }
  }
  fs.writeFileSync(
    path.join(APP_DATA, 'profiles.json'),
    JSON.stringify(profilesData, null, 2),
    'utf8'
  )

  const desktopPrefs = {
    closeToTray: true,
    autoRefreshMinutes: 30,
    bossCheckMinutes: 5,
    bossPartyReminder: { banner: true, windows: true, leadMinutes: 10 },
    sundayMapleNotice: { enabled: true, dismissedNoticeId: null },
    reminders: [
      {
        id: 'weekly-reset',
        kind: 'bosses',
        enabled: true,
        days: [3],
        hour: 21,
        minute: 0,
        message: '',
        updatedAt: clearIso
      },
      {
        id: 'custom-check',
        kind: 'custom',
        enabled: true,
        days: [0, 6],
        hour: 20,
        minute: 30,
        message: '유니온 코인 수령 및 익스트림 성장의 비약 교환',
        updatedAt: clearIso
      }
    ]
  }
  fs.writeFileSync(
    path.join(USER_DATA, 'desktop-preferences.json'),
    JSON.stringify(desktopPrefs, null, 2),
    'utf8'
  )
}

function jsonResponse(status, body) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' }
  })
}

function handleNexonMock(url) {
  const pathname = url.pathname
  const ocid = url.searchParams.get('ocid')
  const date = url.searchParams.get('date')
  const char = characters.find((c) => c.ocid === ocid) || characters[0]

  if (pathname === '/maplestory/v1/character/list') {
    return jsonResponse(200, {
      account_list: [
        {
          account_id: 'acc-main',
          character_list: [
            {
              ocid: 'demo-ocid-hero-0001',
              character_name: '캐릭터A',
              world_name: '스카니아',
              character_class: '히어로',
              character_level: 288
            },
            {
              ocid: 'demo-ocid-bishop-0002',
              character_name: '캐릭터B',
              world_name: '스카니아',
              character_class: '비숍',
              character_level: 285
            },
            {
              ocid: 'demo-ocid-nl-0003',
              character_name: '캐릭터C',
              world_name: '루나',
              character_class: '나이트로드',
              character_level: 282
            },
            {
              ocid: 'demo-ocid-adele-0004',
              character_name: '캐릭터D',
              world_name: '스카니아',
              character_class: '아델',
              character_level: 276
            },
            {
              ocid: 'demo-ocid-fp-0005',
              character_name: '캐릭터E',
              world_name: '스카니아',
              character_class: '아크메이지(불,독)',
              character_level: 268
            },
            {
              ocid: 'demo-ocid-viper-0006',
              character_name: '캐릭터F',
              world_name: '스카니아',
              character_class: '바이퍼',
              character_level: 262
            }
          ]
        }
      ]
    })
  }

  if (pathname === '/maplestory/v1/character/basic') {
    const extraMap = {
      'demo-ocid-fp-0005': {
        name: '캐릭터E',
        worldName: '스카니아',
        className: '아크메이지(불,독)',
        level: 268,
        avatarUrl: mock.AVATARS.archmage,
        guildName: '단풍잎'
      },
      'demo-ocid-viper-0006': {
        name: '캐릭터F',
        worldName: '스카니아',
        character_class: '바이퍼',
        className: '바이퍼',
        level: 262,
        avatarUrl: mock.AVATARS.viper,
        guildName: '단풍잎'
      }
    }
    const target = extraMap[ocid] || char
    let level = target.level
    let expRate = '64.820'
    if (date) {
      const daysAgo = Math.max(
        0,
        Math.round((Date.now() - Date.parse(`${date}T00:00:00+09:00`)) / (24 * 60 * 60 * 1000))
      )
      level = daysAgo > 18 ? target.level - 1 : target.level
      const baseRate = daysAgo > 18 ? 99 - (daysAgo - 18) * 3.1 : 68 - daysAgo * 3.4
      expRate = Math.max(2.4, Math.min(98.5, baseRate)).toFixed(3)
    }
    return jsonResponse(200, {
      date: date || null,
      character_name: target.name,
      world_name: target.worldName,
      character_gender: '남',
      character_class: target.className,
      character_class_level: '6',
      character_level: level,
      character_exp: 12500000000000,
      character_exp_rate: expRate,
      character_guild_name: target.guildName,
      character_image: target.avatarUrl,
      character_date_create: '2020-01-01T00:00+09:00',
      access_flag: 'true',
      liberation_quest_clear_flag: 'true'
    })
  }

  if (pathname === '/maplestory/v1/character/stat') {
    let cp = 584200000
    if (date) {
      const daysAgo = Math.max(
        0,
        Math.round((Date.now() - Date.parse(`${date}T00:00:00+09:00`)) / (24 * 60 * 60 * 1000))
      )
      cp = Math.round(584200000 - daysAgo * 1850000)
    }
    return jsonResponse(200, mock.buildStatResponse(cp))
  }

  // 기타 능력치 (마스터라벨 플러스, v2.74.0~) — 최신 조회는 date가 null로 온다
  if (pathname === '/maplestory/v1/character/other-stat') {
    return jsonResponse(200, {
      date: null,
      other_stat: [
        {
          other_stat_type: '[마스터라벨 플러스] 전투 플러스',
          stat_info: [
            { stat_name: '공격력', stat_value: '60' },
            { stat_name: 'STR', stat_value: '140' },
            { stat_name: 'HP', stat_value: '7000' }
          ]
        },
        {
          other_stat_type: '[마스터라벨 플러스] 성장 플러스',
          stat_info: [{ stat_name: '추가 경험치 획득', stat_value: '10' }]
        }
      ]
    })
  }

  if (pathname === '/maplestory/v1/character/popularity') {
    return jsonResponse(200, { date: null, popularity: 1420 })
  }

  if (pathname === '/maplestory/v1/character/item-equipment') {
    return jsonResponse(200, mock.buildEquipmentResponse())
  }

  if (pathname === '/maplestory/v1/character/hexamatrix') {
    return jsonResponse(200, mock.buildHexaMatrixResponse())
  }

  if (pathname === '/maplestory/v1/character/hexamatrix-stat') {
    return jsonResponse(200, mock.buildHexaStatResponse())
  }

  if (pathname === '/maplestory/v1/character/symbol-equipment') {
    return jsonResponse(200, mock.buildSymbolResponse())
  }

  const unionAll = mock.buildUnionAll()
  if (pathname === '/maplestory/v1/user/union') {
    if (date) {
      const daysAgo = Math.max(
        0,
        Math.round((Date.now() - Date.parse(`${date}T00:00:00+09:00`)) / (24 * 60 * 60 * 1000))
      )
      return jsonResponse(200, {
        ...unionAll.union,
        date,
        union_level: 9520 - Math.floor(daysAgo * 1.5),
        union_artifact_level: 48 - Math.floor(daysAgo / 9)
      })
    }
    return jsonResponse(200, unionAll.union)
  }
  if (pathname === '/maplestory/v1/ranking/union') return jsonResponse(200, unionAll.unionRanking)
  if (pathname === '/maplestory/v1/user/union-raider')
    return jsonResponse(200, unionAll.unionRaider)
  if (pathname === '/maplestory/v1/user/union-artifact')
    return jsonResponse(200, unionAll.unionArtifact)
  if (pathname === '/maplestory/v1/user/union-champion')
    return jsonResponse(200, unionAll.unionChampion)

  if (pathname === '/maplestory/v1/ranking/overall') {
    const world = url.searchParams.get('world_name')
    const cls = url.searchParams.get('class')
    let rank = 1248
    if (world && cls) rank = 24
    else if (cls) rank = 84
    else if (world) rank = 312
    return jsonResponse(200, {
      ranking: [
        {
          date: date || todayKst,
          ranking: rank,
          character_name: char.name,
          world_name: char.worldName,
          class_name: '전사',
          sub_class_name: char.className,
          character_level: char.level,
          character_exp: 12500000000000,
          character_popularity: 1420,
          character_guildname: char.guildName
        }
      ]
    })
  }

  if (pathname === '/maplestory/v1/character/ability') {
    const info = [
      {
        ability_no: '1',
        ability_grade: '레전드리',
        ability_value: '보스 몬스터 공격 시 데미지 20% 증가'
      },
      { ability_no: '2', ability_grade: '유니크', ability_value: '크리티컬 확률 20% 증가' },
      {
        ability_no: '3',
        ability_grade: '유니크',
        ability_value: '상태 이상에 걸린 대상 공격 시 데미지 8% 증가'
      }
    ]
    return jsonResponse(200, {
      date: null,
      ability_grade: '레전드리',
      ability_info: info,
      remain_fame: 4820000,
      preset_no: 1,
      ability_preset_1: { ability_preset_grade: '레전드리', ability_info: info },
      ability_preset_2: {
        ability_preset_grade: '레전드리',
        ability_info: [
          { ability_no: '1', ability_grade: '레전드리', ability_value: '아이템 드롭률 20% 증가' },
          { ability_no: '2', ability_grade: '유니크', ability_value: '메소 획득량 15% 증가' },
          {
            ability_no: '3',
            ability_grade: '유니크',
            ability_value: '일반 몬스터 공격 시 데미지 8% 증가'
          }
        ]
      },
      ability_preset_3: { ability_preset_grade: '레전드리', ability_info: info }
    })
  }

  if (pathname === '/maplestory/v1/character/set-effect') {
    return jsonResponse(200, {
      date: null,
      set_effect: [
        {
          set_name: '에테르넬 세트 (전사)',
          total_set_count: 8,
          set_effect_info: [
            {
              set_count: 2,
              set_option:
                '최대 HP / 최대 MP +2500, 공격력/마력 +40, 보스 몬스터 공격 시 데미지 +10%'
            },
            {
              set_count: 3,
              set_option: '올스탯 +50, 공격력/마력 +40, 보스 몬스터 공격 시 데미지 +10%'
            },
            {
              set_count: 4,
              set_option: '공격력/마력 +40, 방어율 무시 +15%, 보스 몬스터 공격 시 데미지 +10%'
            },
            { set_count: 5, set_option: '공격력/마력 +40, 크리티컬 데미지 +6%' },
            { set_count: 6, set_option: '공격력/마력 +40, 보스 몬스터 공격 시 데미지 +15%' },
            { set_count: 7, set_option: '올스탯 +50, 공격력/마력 +40, 크리티컬 데미지 +6%' },
            { set_count: 8, set_option: '공격력/마력 +40, 보스 몬스터 공격 시 데미지 +15%' }
          ]
        },
        {
          set_name: '칠흑의 보스 세트',
          total_set_count: 9,
          set_effect_info: [
            {
              set_count: 2,
              set_option:
                '올스탯 +10, 최대 HP +250, 공격력/마력 +10, 보스 몬스터 공격 시 데미지 +10%'
            },
            { set_count: 4, set_option: '올스탯 +15, 공격력/마력 +15, 크리티컬 데미지 +5%' },
            { set_count: 7, set_option: '올스탯 +15, 공격력/마력 +15, 크리티컬 데미지 +5%' },
            { set_count: 9, set_option: '올스탯 +15, 공격력/마력 +15, 크리티컬 데미지 +5%' }
          ]
        }
      ]
    })
  }

  if (pathname === '/maplestory/v1/character/link-skill') {
    const skills = [
      ['와일드 레이지', '데미지 15% 증가', 3],
      ['무아', '전투 상태 지속 시 데미지 최대 16% 증가', 3],
      ['전투의 흐름', '이동 시 데미지 최대 12% 증가', 2],
      ['프라이어 프리퍼레이션', '처치 및 보스 타격 시 데미지 17% 증가', 2],
      ['소울 컨트랙트', '10초 동안 데미지 60% 증가', 3],
      ['판단', '크리티컬 데미지 4% 증가', 2],
      ['퍼미에이트', '방어율 무시 20% 증가', 3],
      ['륀느의 축복', '방어율 무시 10% 증가, 받는 피해 감소', 5],
      ['엘프의 축복', '경험치 15% 추가 획득', 3],
      ['시그너스 블레스', '공격력/마력 25 증가, 상태 이상 내성 15 증가', 6],
      ['데들리 인스팅트', '크리티컬 확률 15% 증가', 2],
      ['아이언 윌', '최대 HP 15% 증가', 2]
    ].map(([skill_name, skill_effect, skill_level]) => ({
      skill_name,
      skill_description: skill_effect,
      skill_level,
      skill_effect,
      skill_icon: ''
    }))
    return jsonResponse(200, {
      date: null,
      character_class: '히어로',
      character_link_skill: skills,
      character_link_skill_preset_1: skills,
      character_link_skill_preset_2: skills.slice(0, 10),
      character_link_skill_preset_3: skills,
      character_owned_link_skill: {
        skill_name: '인빈서블 빌리프',
        skill_description: 'HP가 15% 이하로 떨어질 때 자동 회복',
        skill_level: 6,
        skill_effect: '발동 시 3초 동안 매초 최대 HP의 35% 회복',
        skill_icon: ''
      }
    })
  }

  if (pathname === '/maplestory/v1/character/vmatrix') {
    return jsonResponse(200, {
      date: null,
      character_class: '히어로',
      character_v_matrix_remain_slot_upgrade_point: 0,
      character_v_core_equipment: [
        {
          slot_id: '0',
          v_core_name: '소드 오브 버닝 소울',
          v_core_type: '스킬 코어',
          v_core_level: 30
        },
        { slot_id: '1', v_core_name: '콤보 데스폴트', v_core_type: '스킬 코어', v_core_level: 30 },
        { slot_id: '2', v_core_name: '콤보 인스팅트', v_core_type: '스킬 코어', v_core_level: 30 },
        { slot_id: '3', v_core_name: '소드 일루전', v_core_type: '스킬 코어', v_core_level: 30 },
        { slot_id: '4', v_core_name: '오라 웨폰', v_core_type: '스킬 코어', v_core_level: 30 },
        {
          slot_id: '5',
          v_core_name: '메이플 여신의 축복',
          v_core_type: '스킬 코어',
          v_core_level: 30
        },
        {
          slot_id: '6',
          v_core_name: '레이징 블로우 / 파이널 어택 / 라이징 레이지',
          v_core_type: '강화 코어',
          v_core_level: 60
        },
        {
          slot_id: '7',
          v_core_name: '인사이징 / 패닉 / 발할라',
          v_core_type: '강화 코어',
          v_core_level: 60
        },
        { slot_id: '8', v_core_name: '일격필살 I', v_core_type: '특수 코어', v_core_level: 1 }
      ]
    })
  }

  if (pathname === '/maplestory/v1/character/skill') {
    return jsonResponse(200, { character_skill: [] })
  }

  if (pathname === '/maplestory/v1/scheduler/character-state') {
    return jsonResponse(200, mock.buildHomeworkScheduler(char.name, char.worldName))
  }

  if (pathname === '/maplestory/v1/ouid') {
    return jsonResponse(200, { ouid: 'demo-ouid-0001' })
  }

  if (pathname === '/maplestory/v1/history/starforce') {
    const yesterday = new Date(Date.now() + 9 * 3600 * 1000 - 24 * 3600 * 1000)
      .toISOString()
      .slice(0, 10)
    if (date === todayKst || date === yesterday) {
      return jsonResponse(200, mock.buildStarforceHistory(date))
    }
    return jsonResponse(200, { count: 0, next_cursor: '', starforce_history: [] })
  }

  if (pathname === '/maplestory/v1/history/potential') {
    const yesterday = new Date(Date.now() + 9 * 3600 * 1000 - 24 * 3600 * 1000)
      .toISOString()
      .slice(0, 10)
    if (date === todayKst || date === yesterday) {
      return jsonResponse(200, mock.buildPotentialHistory(date))
    }
    return jsonResponse(200, { count: 0, next_cursor: '', potential_history: [] })
  }

  if (pathname === '/maplestory/v1/history/cube') {
    const yesterday = new Date(Date.now() + 9 * 3600 * 1000 - 24 * 3600 * 1000)
      .toISOString()
      .slice(0, 10)
    if (date === todayKst || date === yesterday) {
      return jsonResponse(200, mock.buildCubeHistory(date))
    }
    return jsonResponse(200, { count: 0, next_cursor: '', cube_history: [] })
  }

  if (pathname === '/maplestory/v1/history/soul-potential') {
    return jsonResponse(200, {
      count: 0,
      next_cursor: '',
      potential_history: [],
      cube_history: [],
      soul_potential_history: []
    })
  }

  if (pathname === '/maplestory/v1/notice-event') {
    return jsonResponse(200, { event_notice: noticeMocks.eventNotice })
  }
  if (pathname === '/maplestory/v1/notice') {
    return jsonResponse(200, { notice: noticeMocks.notice })
  }
  if (pathname === '/maplestory/v1/notice-update') {
    return jsonResponse(200, { update_notice: noticeMocks.updateNotice })
  }
  if (pathname === '/maplestory/v1/notice-cashshop') {
    return jsonResponse(200, { cashshop_notice: noticeMocks.cashshopNotice })
  }

  return jsonResponse(404, { error: { name: 'OPENAPI00004', message: 'not mocked' } })
}

globalThis.fetch = async (input) => {
  const url = String(typeof input === 'string' ? input : input.url)
  if (url.startsWith(NEXON_API)) return handleNexonMock(new URL(url))
  if (url === 'https://maplestory.nexon.com/News/Event') {
    return new Response(noticeMocks.eventSiteHtml, {
      status: 200,
      headers: { 'content-type': 'text/html; charset=utf-8' }
    })
  }
  const thumbMatch = url.match(/^https:\/\/file\.nexon\.com\/mock-event-thumb-(\d+)\.svg$/)
  if (thumbMatch && noticeMocks.eventThumbSvgs[thumbMatch[1]]) {
    return new Response(noticeMocks.eventThumbSvgs[thumbMatch[1]], {
      status: 200,
      headers: { 'content-type': 'image/svg+xml' }
    })
  }
  throw new Error(`Blocked external fetch: ${url}`)
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
let win = null
let frameDelta = 36

/**
 * 메인 창은 Windows 제목 표시줄을 숨긴 창(L자 틀)이라 바깥 크기와 안쪽 크기가 같다. 촬영 크기(가로 960 기준 안쪽 944 등)가
 * 예전(테두리·제목 표시줄이 있던 창)과 같게, 바깥 크기를 받으면 예전 창 틀만큼 빼서 안쪽 크기로 맞춘다
 */
const LEGACY_FRAME = { width: 16, height: 39 }
function setWinSize(width, height) {
  const [winW, winH] = win.getSize()
  const [contentW, contentH] = win.getContentSize()
  if (winW === contentW && winH === contentH) {
    // 최소 크기(960×600)가 이제 안쪽 크기라, 예전 안쪽 폭(944)으로 줄일 수 있게 촬영 중에는 푼다
    win.setMinimumSize(1, 1)
    win.setContentSize(width - LEGACY_FRAME.width, height - LEGACY_FRAME.height)
  } else {
    win.setSize(width, height)
  }
}

const js = (code) => win.webContents.executeJavaScript(code, true)
const TWO_FRAMES =
  'new Promise((resolve) => { const fallback = setTimeout(resolve, 400); requestAnimationFrame(() => requestAnimationFrame(() => { clearTimeout(fallback); resolve() })) })'

async function waitFor(label, fn, timeoutMs = 20000) {
  const start = Date.now()
  while (Date.now() - start < timeoutMs) {
    try {
      const ok = await fn()
      if (ok) return ok
    } catch {
      // retry until ready
    }
    await sleep(200)
  }
  throw new Error(`Timeout waiting for: ${label}`)
}

/**
 * 화면에 오류가 보이면 촬영을 멈춘다 (오류 화면이 웹 가이드에 올라가지 않게).
 * 오류 배너(`data-error-banner`)·오류 알림(`role="alert"`)·넥슨 오류 팝업(`role="alertdialog"`)과
 * 화면에 나오면 안 되는 개발용 오류 원문을 찾는다
 */
async function assertNoErrorOnScreen(target, name) {
  const found = await target.webContents.executeJavaScript(`(() => {
    const el = document.querySelector('[data-error-banner], [role="alert"], [role="alertdialog"]')
    if (el) return (el.getAttribute('data-error-banner') || el.getAttribute('role')) + ': ' + el.textContent.trim().slice(0, 120)
    const raw = (document.body.innerText || '').match(/Error invoking remote method[^\\n]{0,80}|[A-Za-z]+Error: [^\\n]{0,80}|OPENAPI\\d{5}/)
    return raw ? 'raw: ' + raw[0] : null
  })()`)
  if (found) throw new Error(`화면에 오류가 보여 ${name}.png 촬영을 멈춥니다 — ${found}`)
}

/**
 * 가로폭 960px 고정, 세로폭은 각 화면/모달의 컨텐츠 높이에 맞춰 가변 조정 후 촬영
 */
async function shotFit(name, opts = {}) {
  const width = 960

  if (opts.height) {
    setWinSize(width, opts.height)
    await sleep(250)
    if (typeof opts.scrollTop === 'number') {
      await js(`document.querySelector('main')?.scrollTo(0, ${opts.scrollTop})`)
      await sleep(150)
    }
  } else if (opts.modal) {
    setWinSize(width, 920)
    await sleep(200)
    const modalH = await js(`(() => {
      const modals = [...document.querySelectorAll('.fixed.inset-0')].filter(el => {
        const s = getComputedStyle(el)
        return s.display !== 'none' && s.visibility !== 'hidden' && el.getBoundingClientRect().height > 100
      })
      const topModal = modals[modals.length - 1]
      if (!topModal) return 820
      const box = topModal.firstElementChild
      const r = box ? box.getBoundingClientRect() : topModal.getBoundingClientRect()
      return Math.ceil(r.height)
    })()`)
    const innerH = Math.max(820, Math.min(1180, modalH + 76))
    setWinSize(width, innerH + frameDelta)
    await sleep(250)
  } else {
    // 일반 페이지 가변 세로폭 계산
    setWinSize(width, 760)
    await sleep(180)
    const scrollTop = opts.scrollTop || 0
    await js(`document.querySelector('main')?.scrollTo(0, ${scrollTop})`)
    await sleep(150)

    const calcInnerH = await js(`(() => {
      const main = document.querySelector('main')
      if (!main) return 840
      const sh = main.scrollHeight
      const st = main.scrollTop
      const remaining = sh - st
      const maxFull = ${opts.maxFullHeight || 1180}
      const maxSnap = ${opts.maxSnapHeight || 1040}
      const minH = ${opts.minInnerHeight || 780}
      if (st === 0 && sh <= maxFull) {
        return Math.max(minH, sh + 8)
      }
      if (st > 0 && remaining <= maxFull) {
        return Math.max(minH, remaining + 12)
      }
      // 긴 페이지의 경우 카드나 행이 중간에서 잘리지 않도록 자연스러운 경계선을 찾는다
      const candidates = [...main.querySelectorAll('.rounded-2xl, .rounded-xl, tr, section')]
        .map(el => {
          const r = el.getBoundingClientRect()
          return { top: r.top, bottom: r.bottom, height: r.height }
        })
        .filter(r => r.height >= 36 && r.bottom >= minH && r.bottom <= maxSnap)
      if (candidates.length > 0) {
        const maxBottom = Math.max(...candidates.map(c => c.bottom))
        return Math.ceil(maxBottom + 20)
      }
      return ${opts.fallbackInner || 920}
    })()`)

    setWinSize(width, calcInnerH + frameDelta)
    await sleep(250)
    if (scrollTop > 0) {
      await js(`document.querySelector('main')?.scrollTo(0, ${scrollTop})`)
      await sleep(120)
    }
  }

  await js(TWO_FRAMES)
  win.webContents.invalidate()
  await sleep(150)
  await assertNoErrorOnScreen(win, name)
  const image = await win.webContents.capturePage()
  const pngBuffer = image.toPNG()
  if (pngBuffer.length < 1000) {
    throw new Error(`Captured screenshot too small (${pngBuffer.length} bytes): ${name}.png`)
  }
  const outPath = path.join(SHOTS, `${name}.png`)
  fs.writeFileSync(outPath, pngBuffer)
  const sz = image.getSize()
  console.log(`Captured: ${name}.png (${sz.width}x${sz.height})`)
}

async function captureDropRecordAndStoragePanels() {
  // 수익 내역 사진 (p03-drop-records.png)
  await clickButtonText('수익 내역', 'main')
  await sleep(350)
  const recBox = await js(`(() => {
    const main = document.querySelector('main')
    const btn = [...document.querySelectorAll('main button')].find(b => b.textContent.includes('수익 내역'))
    const panel = btn?.closest('.rounded-2xl')
    if (!main || !panel) return { scrollTop: 520, height: 500 }
    const r = panel.getBoundingClientRect()
    return {
      scrollTop: Math.max(0, Math.round(r.top + main.scrollTop - 16)),
      height: Math.ceil(r.height + 32)
    }
  })()`)
  await shotFit('p03-drop-records', {
    scrollTop: recBox.scrollTop,
    height: recBox.height + frameDelta
  })

  // 드롭 보관함 사진 (p03-drop-storage.png)
  await clickButtonText('드롭 보관함', 'main')
  await sleep(450)
  // 첫 번째 보관 아이템('거대한 공포') 클릭하여 [판매]/[사용]/[메모]/[삭제] 버튼 노출
  await js(`(() => {
    const itemSpan = [...document.querySelectorAll('main span[title]')].find(el => el.getAttribute('title') === '거대한 공포')
    itemSpan?.closest('button')?.click()
  })()`)
  await sleep(350)
  const stBox = await js(`(() => {
    const main = document.querySelector('main')
    const btn = [...document.querySelectorAll('main button')].find(b => b.textContent.includes('드롭 보관함'))
    const panel = btn?.closest('.rounded-2xl')
    if (!main || !panel) return { scrollTop: 520, height: 500 }
    const r = panel.getBoundingClientRect()
    return {
      scrollTop: Math.max(0, Math.round(r.top + main.scrollTop - 16)),
      height: Math.ceil(r.height + 32)
    }
  })()`)
  await shotFit('p03-drop-storage', {
    scrollTop: stBox.scrollTop,
    height: stBox.height + frameDelta
  })
}

/** 노트 페이지 4개 탭 (p13-notes-*.png) */
async function captureNotesPage() {
  await clickNav('노트')
  await sleep(700)
  // 13-0. 노트 목록 → 노트 하나 펼쳐 마크다운 미리보기
  await shotFit('p13-notes-free', { maxFullHeight: 1120, maxSnapHeight: 1040 })
  await clickButtonText('이번 주 보스 루틴', 'main')
  await sleep(500)
  await shotFit('p13-notes-free-open', { height: 900, scrollTop: 0 })

  // 13-1. 착용 장비 메모 (보스용 세팅 스냅샷 펼침)
  await clickButtonText('착용 장비 메모', 'main')
  await sleep(600)
  await clickButtonText('보스용 세팅', 'main')
  await sleep(700)
  // 무기 칸을 골라 아이템 정보와 칸 메모를 함께 보여 준다
  await js(`document.querySelector('main button[title^="제네시스 투핸드소드"]')?.click()`)
  await sleep(450)
  await shotFit('p13-notes-equipment', { maxFullHeight: 1180, maxSnapHeight: 1060 })

  // 13-2. 스펙업 목표
  await clickButtonText('스펙업 목표', 'main')
  await sleep(600)
  await shotFit('p13-notes-spec-goal', { maxFullHeight: 1180, maxSnapHeight: 1060 })

  // 13-3. 링크 모음
  await clickButtonText('링크 모음', 'main')
  await sleep(600)
  await shotFit('p13-notes-links', { maxFullHeight: 1180, maxSnapHeight: 1060 })
}

/** 보스 페이지 6개 탭 (p14-boss-*.png) */
async function captureBossPage() {
  await clickNav('보스')
  await sleep(700)
  // 14-1. 보스 파티 (기본 탭) — 입력 폼 아래 파티 목록(익스 검마 고정팟)부터 보이도록 스크롤
  const partyScrollTop = await js(`(() => {
    const main = document.querySelector('main')
    const title = [...document.querySelectorAll('main *')].find(
      (el) => el.children.length === 0 && el.textContent.trim() === '익스 검마 고정팟'
    )
    const card = title?.closest('.rounded-2xl')
    if (!main || !card) return 600
    return Math.max(0, Math.round(card.getBoundingClientRect().top + main.scrollTop - 16))
  })()`)
  await shotFit('p14-boss-party', { height: 1080, scrollTop: partyScrollTop })

  // 14-2. 파티 일정표
  await clickButtonText('파티 일정표', 'main', true)
  await sleep(500)
  await shotFit('p14-boss-schedule', { maxFullHeight: 1120 })

  // 14-3. 보스 클리어 타임 (보스별 요약)
  await clickButtonText('보스 클리어 타임', 'main')
  await sleep(600)
  await shotFit('p14-boss-time', { maxFullHeight: 1180, maxSnapHeight: 1060 })

  // 14-4. 클리어 추이 (캐릭터별 날짜 그래프)
  await clickButtonText('클리어 추이', 'main', true)
  await sleep(700)
  await shotFit('p14-boss-trend', { maxFullHeight: 1080 })

  // 14-5. 보스별 수익
  await clickButtonText('보스별 수익', 'main', true)
  await sleep(600)
  await shotFit('p14-boss-income', { maxFullHeight: 1180, maxSnapHeight: 1060 })

  // 14-6. 결정 가격표
  await clickButtonText('결정 가격표', 'main', true)
  await sleep(600)
  await shotFit('p14-boss-price', { maxFullHeight: 1180, maxSnapHeight: 1060 })
}

/** 새소식 페이지 4개 탭 (p15-events-*.png) */
async function captureEventsPage() {
  await clickNav('새소식')
  await waitFor(
    'events cards',
    () => js(`document.querySelectorAll('[data-event-notice]').length > 0`),
    15000
  )
  await sleep(900)
  await shotFit('p15-events-event', { maxFullHeight: 1180, maxSnapHeight: 1060 })

  await clickButtonText('공지', 'main', true)
  await sleep(500)
  await shotFit('p15-events-notice', { maxFullHeight: 1180, maxSnapHeight: 1060 })

  await clickButtonText('업데이트', 'main', true)
  await sleep(500)
  await shotFit('p15-events-update', { maxFullHeight: 1180, maxSnapHeight: 1060 })

  await clickButtonText('캐시샵', 'main', true)
  await sleep(500)
  await shotFit('p15-events-cashshop', { maxFullHeight: 1180, maxSnapHeight: 1060 })
}

async function clickNav(label) {
  await js(`document.querySelector('button[aria-label=${JSON.stringify(label)}]')?.click()`)
  await sleep(500)
  await js(`document.querySelector('main')?.scrollTo(0, 0)`)
}

async function clickButtonText(text, scope = 'body', exact = false) {
  return js(`(() => {
    const root = document.querySelector(${JSON.stringify(scope)}) || document.body
    const btn = [...root.querySelectorAll('button')].find((b) => {
      const t = b.textContent.trim()
      return ${exact ? `t === ${JSON.stringify(text)}` : `t.includes(${JSON.stringify(text)})`}
    })
    if (!btn) return false
    btn.click()
    return true
  })()`)
}

async function closeTopModal() {
  await js(`(() => {
    const closeBtn =
      document.querySelector('.fixed.inset-0 button[aria-label="닫기"]') ||
      [...document.querySelectorAll('.fixed.inset-0 button')].find(b => b.textContent.trim() === '닫기' || b.textContent.trim() === '취소' || b.textContent.trim() === '확인')
    if (closeBtn) {
      closeBtn.click()
      return
    }
    const backdrop = document.querySelector('.fixed.inset-0')
    if (backdrop) backdrop.click()
  })()`)
  await sleep(350)
}

async function runCapture() {
  win = await waitFor('main window', () =>
    BrowserWindow.getAllWindows().find(
      (w) => !w.isDestroyed() && /index\.html$/.test(w.webContents.getURL())
    )
  )
  setWinSize(960, 876)
  win.center()

  await waitFor('dashboard ready', () =>
    js(`!!window.storeApi && document.querySelectorAll('[role="switch"]').length >= 2`)
  )
  await js(`(() => {
    localStorage.setItem('theme', 'dark')
    localStorage.setItem('cardStyle', 'legacy')
    localStorage.removeItem('cardColors')
    document.documentElement.dataset.theme = 'dark'
    document.documentElement.dataset.cardStyle = 'legacy'
    document.documentElement.classList.add('dark')
    location.reload()
  })()`)
  await sleep(500)
  await waitFor('dashboard ready after legacy cardStyle reload', () =>
    js(
      `!!window.storeApi && document.querySelectorAll('[role="switch"]').length >= 2 && document.documentElement.dataset.cardStyle === 'legacy'`
    )
  )
  await sleep(1200)

  const [, actualWinH] = win.getSize()
  const [, actualContentH] = win.getContentSize()
  // 창 틀이 없으면(제목 표시줄을 숨긴 창) setWinSize가 예전 창 틀을 흉내 내므로 그 높이를 쓴다
  frameDelta =
    actualWinH === actualContentH
      ? LEGACY_FRAME.height
      : Math.max(0, Math.min(80, actualWinH - actualContentH))
  console.log('Measured frameDelta:', frameDelta, `(${actualWinH} - ${actualContentH})`)

  // 개발 전용 UI 및 토스트 알림 숨기기 스타일 주입
  await js(`(() => {
    const style = document.createElement('style')
    style.textContent = \`
      :root { --title-bar-height: 0px !important; }
      main { border-top-width: 0 !important; border-top-left-radius: 0 !important; }
      button[aria-label="개발 관리자"] { display: none !important; }
      div[title="가상 시간 활성"] { display: none !important; }
      [role="status"] { display: none !important; }
      .fixed.bottom-5.right-5, .fixed.bottom-4.right-4, .fixed.top-4.right-4 { display: none !important; }
    \`
    document.head.appendChild(style)
  })()`)

  // ════════════════════════════════════════════════════════════════
  // 01. 대시보드 (Dashboard)
  // ════════════════════════════════════════════════════════════════
  if (process.env.ONLY_CALENDAR === '1') {
    await clickNav('활동 달력')
    await sleep(700)
    await js(`document.querySelector('button[title="이전 달"]')?.click()`)
    await sleep(450)
    await shotFit('p06-calendar-main', { height: 880 })
    await js(`(() => {
      const badges = [...document.querySelectorAll('span[title^="일간 총 수익:"]')]
      const targetBadge = badges.find(b => b.textContent.includes('42.09억')) || badges[4] || badges[0]
      const cellBtn = targetBadge ? targetBadge.closest('button') : null
      if (cellBtn) cellBtn.click()
    })()`)
    await sleep(500)
    await shotFit('p06-calendar-detail', { modal: true })
    await closeTopModal()
    app.exit(0)
    return
  }
  if (process.env.ONLY_DROP === '1') {
    win.setMinimumSize(360, 360)
    await clickNav('드롭 아이템')
    await sleep(600)
    await shotFit('p03-drop-main', { maxSnapHeight: 1020 })
    await captureDropRecordAndStoragePanels()
    app.exit(0)
    return
  }
  if (process.env.ONLY_NOTES === '1') {
    win.setMinimumSize(360, 360)
    await captureNotesPage()
    await captureBossPage()
    app.exit(0)
    return
  }
  if (process.env.ONLY_EVENTS === '1') {
    win.setMinimumSize(360, 360)
    await captureEventsPage()
    app.exit(0)
    return
  }
  if (process.env.ONLY_SETTINGS === '1') {
    win.setMinimumSize(360, 360)
    await clickNav('설정')
    await sleep(600)
    await clickButtonText('알림', 'main', true)
    await sleep(600)
    await shotFit('p12-settings-notification', { maxFullHeight: 1180, maxSnapHeight: 1060 })

    await clickButtonText('정보', 'main', true)
    await sleep(600)
    await shotFit('p12-settings-info', { maxFullHeight: 1180, maxSnapHeight: 1060 })
    console.log('ONLY_SETTINGS captured successfully!')
    app.exit(0)
    return
  }
  if (process.env.ONLY_FIX === '1') {
    await clickNav('대시보드')
    await sleep(700)
    await shotFit('p01-dashboard-char-list', { height: 1050, scrollTop: 465 })

    await clickNav('수익 현황')
    await sleep(700)
    await js(`(() => {
      const cards = [...document.querySelectorAll('main div.cursor-pointer')]
      const target = cards.find(el => el.textContent.includes('결정') && el.textContent.includes('%'))
      if (target) target.click()
    })()`)
    await sleep(500)
    await shotFit('p02-income-detail', { height: 950, scrollTop: 0 })

    await clickNav('드롭 아이템')
    await sleep(600)
    await js(`document.querySelector('div[title="마력이 깃든 안대"]')?.click()`)
    await sleep(450)
    const dropScrollTop = await js(`(() => {
      const main = document.querySelector('main')
      const el = document.querySelector('div[title="마력이 깃든 안대"]')?.closest('.rounded-2xl')
      if (!main || !el) return 880
      return Math.max(0, Math.round(el.getBoundingClientRect().top + main.scrollTop - 16))
    })()`)
    await shotFit('p03-drop-prices', { scrollTop: dropScrollTop, height: 1060 })

    await clickNav('사냥 기록')
    await sleep(600)
    await clickButtonText('사냥 위젯', 'main')
    const pipWin = await waitFor('hunting pip window', () =>
      BrowserWindow.getAllWindows().find(
        (w) => !w.isDestroyed() && w.webContents.getURL().includes('view=hunting-pip')
      )
    )
    await sleep(1000)
    pipWin.setSize(380, 790)
    await pipWin.webContents.executeJavaScript(
      `(() => {
      document.documentElement.dataset.theme = 'dark'
      document.documentElement.classList.add('dark')
    })()`,
      true
    )
    await sleep(400)
    pipWin.webContents.invalidate()
    await sleep(200)
    await assertNoErrorOnScreen(pipWin, 'hunting-pip')
    const pipImg = await pipWin.webContents.capturePage()
    fs.writeFileSync(path.join(SHOTS, 'p05-hunting-widget.png'), pipImg.toPNG())
    console.log('Captured: p05-hunting-widget.png', pipImg.getSize())
    pipWin.close()

    await clickNav('캐릭터 히스토리')
    await sleep(1500)
    const histScrollTop = await js(`(() => {
      const main = document.querySelector('main')
      const h3 = [...document.querySelectorAll('main h3')].find(h => h.textContent.includes('전투력 히스토리'))
      const card = h3?.closest('.rounded-2xl')
      if (!main || !card) return 680
      return Math.max(0, Math.round(card.getBoundingClientRect().top + main.scrollTop - 16))
    })()`)
    await shotFit('p10-history-combat-union', { height: 1050, scrollTop: histScrollTop })
    app.exit(0)
    return
  }

  await clickNav('대시보드')
  await sleep(700)
  // 대시보드 메인: 상단 4카드 + 별빛 프로필 바 + 캐릭터A 카드가 딱 맞게 떨어지는 876px
  await shotFit('p01-dashboard-main', { height: 876, scrollTop: 0 })

  // 01-0. 보스 등록된 캐릭터 나열된 모습 (캐릭터A ~ 캐릭터D 스택)
  await shotFit('p01-dashboard-char-list', { height: 1050, scrollTop: 465 })
  await js(`document.querySelector('main')?.scrollTo(0, 0)`)
  await sleep(200)

  if (process.env.ONLY_NEW !== '1') {
    // 01-1. 캐릭터 추가 모달 (260Lv+ 빠른 등록)
    await clickButtonText('캐릭터 추가', 'main')
    await sleep(900)
    await shotFit('p01-dashboard-add-char', { modal: true })
    await closeTopModal()

    // 01-2. 보스 설정 모달 (자동 모드)
    await js(`document.querySelectorAll('button[title="보스 설정"]')[0]?.click()`)
    await sleep(600)
    await shotFit('p01-dashboard-boss-auto', { modal: true })
    await closeTopModal()

    // 01-3. 보스 프리셋 (수동 모드 캐릭터의 보스 설정 -> 프리셋 18단계)
    await js(`document.querySelectorAll('button[title="보스 설정"]')[2]?.click()`)
    await sleep(500)
    await clickButtonText('프리셋')
    await sleep(500)
    await shotFit('p01-dashboard-boss-preset', { modal: true })
    await closeTopModal()

    // 01-4. 보스 추적 모드 안내 모달
    await js(`document.querySelector('button[aria-label="보스 추적 모드 안내"]')?.click()`)
    await sleep(500)
    await shotFit('p01-dashboard-mode-guide', { modal: true })
    await closeTopModal()

    // 01-5. 주간 수익 요약 이미지로 저장 미리보기 모달
    await clickButtonText('이미지로 저장', 'main')
    await sleep(900)
    await shotFit('p01-dashboard-share', { modal: true })
    await closeTopModal()
  }

  // ════════════════════════════════════════════════════════════════
  // 02. 수익 현황 (IncomePage)
  // ════════════════════════════════════════════════════════════════
  await clickNav('수익 현황')
  await sleep(800)
  if (process.env.ONLY_NEW !== '1') {
    await shotFit('p02-income-main', { height: 1120, scrollTop: 0 })
  }

  // 02-1. 주간 이미지 저장 미리보기 모달
  await clickButtonText('주간 이미지 저장', 'main')
  await sleep(900)
  await shotFit('p02-income-share-week', { modal: true })
  await closeTopModal()

  // 02-2. 월간 수익 추이 탭 및 월간 이미지 저장 미리보기 모달
  await clickButtonText('월간', 'main', true)
  await sleep(500)
  if (process.env.ONLY_NEW !== '1') {
    await shotFit('p02-income-monthly', { height: 1120, scrollTop: 0 })
  }
  await clickButtonText('월간 이미지 저장', 'main')
  await sleep(900)
  await shotFit('p02-income-share-month', { modal: true })
  await closeTopModal()

  await clickButtonText('주간', 'main', true)
  await sleep(450)

  // 02-3. 결정, 드롭아이템, 가계부 순수익 펼쳐진 모습
  await js(`(() => {
    const cards = [...document.querySelectorAll('main div.cursor-pointer')]
    const target = cards.find(el => el.textContent.includes('결정') && el.textContent.includes('%'))
    if (target) target.click()
  })()`)
  await sleep(500)
  await shotFit('p02-income-detail', { height: 1180, scrollTop: 310 })

  // ════════════════════════════════════════════════════════════════
  // 03. 드롭 아이템 (DropItemSettings)
  // ════════════════════════════════════════════════════════════════
  await clickNav('드롭 아이템')
  await sleep(600)
  if (process.env.ONLY_NEW !== '1') {
    await shotFit('p03-drop-main', { maxSnapHeight: 1020 })

    // 03-1. 파티 분배금 계산기 모달 (36억 마력이 깃든 안대 선택)
    await clickButtonText('파티 분배금 계산기', 'main')
    await sleep(500)
    await js(`(() => {
      const sel = document.querySelector('[role="dialog"] select')
      if (sel) {
        const setter = Object.getOwnPropertyDescriptor(window.HTMLSelectElement.prototype, 'value').set
        setter.call(sel, 'drop-3')
        sel.dispatchEvent(new Event('change', { bubbles: true }))
      }
    })()`)
    await sleep(350)
    await shotFit('p03-drop-split', { modal: true })
    await closeTopModal()
  }

  // 03-1. 수익 내역 및 드롭 보관함 (전체 캡처에서도 누락 없이 최신화)
  await captureDropRecordAndStoragePanels()

  // 03-2. 빠른 등록 아이템 내역과 시세 변동 그래프 사진 (마력이 깃든 안대 시세 차트 펼침)
  await js(`document.querySelector('div[title="마력이 깃든 안대"]')?.click()`)
  await sleep(450)
  const pricesScrollTop = await js(`(() => {
    const main = document.querySelector('main')
    const el = document.querySelector('div[title="마력이 깃든 안대"]')?.closest('.rounded-2xl')
    if (!main || !el) return 880
    return Math.max(0, Math.round(el.getBoundingClientRect().top + main.scrollTop - 16))
  })()`)
  await shotFit('p03-drop-prices', { scrollTop: pricesScrollTop, height: 1060 })

  if (process.env.ONLY_NEW !== '1') {
    // ════════════════════════════════════════════════════════════════
    // 04. 가계부 (Ledger)
    // ════════════════════════════════════════════════════════════════
    await clickNav('가계부')
    await sleep(600)
    await js(`document.querySelector('[data-ledger-category-charts-toggle][aria-expanded="false"]')?.click()`)
    await sleep(400)
    await shotFit('p04-ledger-main', { maxSnapHeight: 1020 })

    // 04-1. 강화 기록 불러오기 모달 (API 연동 지출 자동 합산)
    await js(`document.querySelector('[data-quick-ledger-open]')?.click()`)
    await sleep(1200)
    await shotFit('p04-ledger-quick-enhance', { modal: true })
    await closeTopModal()

    // 04-2. 하단 일자별 가계부 상세 내역 목록
    await shotFit('p04-ledger-list', { scrollTop: 520, maxFullHeight: 1100 })
  }

  // ════════════════════════════════════════════════════════════════
  // 05. 사냥 기록 (PotionSession)
  // ════════════════════════════════════════════════════════════════
  await clickNav('사냥 기록')
  await sleep(600)
  if (process.env.ONLY_NEW !== '1') {
    await shotFit('p05-hunting-main', { height: 1120, scrollTop: 0 })

    // 05-1. 30분 단위(소재비) & 사냥 전/후 차이 자동 계산 입력 모드
    await clickButtonText('30분 단위', 'main', true)
    await clickButtonText('사냥 전/후 계산', 'main', true)
    await sleep(400)
    await shotFit('p05-hunting-diff', { height: 1150, scrollTop: 0 })

    // 05-2. 하단 캐릭터별 1소재 평균 효율 카드 & 사냥 세션 목록
    await clickButtonText('1소재 평균', 'main', true)
    await sleep(400)
    await shotFit('p05-hunting-stats', { scrollTop: 520, maxFullHeight: 1100 })
  }

  // 05-3. 사냥 위젯 (PiP 전용 창 오픈 및 캡처)
  await js(`document.querySelector('main')?.scrollTo(0, 0)`)
  await sleep(200)
  await clickButtonText('사냥 위젯', 'main')
  const pipWin = await waitFor('hunting pip window', () =>
    BrowserWindow.getAllWindows().find(
      (w) => !w.isDestroyed() && w.webContents.getURL().includes('view=hunting-pip')
    )
  )
  await sleep(1200)
  pipWin.setSize(380, 790)
  await pipWin.webContents.executeJavaScript(
    `(() => {
    document.documentElement.dataset.theme = 'dark'
    document.documentElement.classList.add('dark')
  })()`,
    true
  )
  await sleep(400)
  pipWin.webContents.invalidate()
  await sleep(200)
  await assertNoErrorOnScreen(pipWin, 'hunting-pip')
  const pipImg = await pipWin.webContents.capturePage()
  const pipPng = pipImg.toPNG()
  if (pipPng.length < 1000) {
    throw new Error(
      `Captured pip screenshot too small (${pipPng.length} bytes): p05-hunting-widget.png`
    )
  }
  const pipOutPath = path.join(SHOTS, 'p05-hunting-widget.png')
  fs.writeFileSync(pipOutPath, pipPng)
  const pipSz = pipImg.getSize()
  console.log(`Captured: p05-hunting-widget.png (${pipSz.width}x${pipSz.height})`)
  pipWin.close()
  await sleep(300)

  if (process.env.ONLY_NEW !== '1') {
    // ════════════════════════════════════════════════════════════════
    // 06. 활동 달력 (ActivityCalendar — 10월 달력)
    // ════════════════════════════════════════════════════════════════
    await clickNav('활동 달력')
    await sleep(700)
    await js(`document.querySelector('button[title="이전 달"]')?.click()`)
    await sleep(450)
    await shotFit('p06-calendar-main', { height: 880 })

    // 06-1. 날짜 셀 클릭 시 일별 상세 활동 내역 팝업 (10월 3일 +42.09억 보스+드롭 날짜 클릭)
    await js(`(() => {
      const badges = [...document.querySelectorAll('span[title^="일간 총 수익:"]')]
      const targetBadge = badges.find(b => b.textContent.includes('42.09억')) || badges[4] || badges[0]
      const cellBtn = targetBadge ? targetBadge.closest('button') : null
      if (cellBtn) cellBtn.click()
    })()`)
    await sleep(500)
    await shotFit('p06-calendar-detail', { modal: true })
    await closeTopModal()

    // ════════════════════════════════════════════════════════════════
    // 07. 스케줄러 컨텐츠 (Homework)
    // ════════════════════════════════════════════════════════════════
    await clickNav('스케줄러 컨텐츠')
    await sleep(900)
    await shotFit('p07-homework-main', { maxFullHeight: 1420 })

    // 07-1. 전체 컨텐츠 보기 탭
    await clickButtonText('전체', 'main', true)
    await sleep(500)
    await shotFit('p07-homework-all', { maxFullHeight: 1420 })

    // 07-2. 스케줄러 컨텐츠 안내 모달
    await js(`document.querySelector('button[aria-label="등록한 컨텐츠 안내"]')?.click()`)
    await sleep(500)
    await shotFit('p07-homework-help', { modal: true })
    await closeTopModal()
  }

  // ════════════════════════════════════════════════════════════════
  // 13. 노트 (NotesPage — 5개 탭)
  // ════════════════════════════════════════════════════════════════
  await captureNotesPage()
  await captureBossPage()

  if (process.env.ONLY_NEW !== '1') {
    // ════════════════════════════════════════════════════════════════
    // 08. 장비 확인 (CharacterEquipment)
    // ════════════════════════════════════════════════════════════════
    await clickNav('장비 확인')
    await sleep(400)
    await clickButtonText('새로고침', 'main')
    await sleep(900)
    await shotFit('p08-equipment-main', { maxFullHeight: 1120 })

    // 08-1. 장비 슬롯 클릭 -> 인게임 스타일 상세 툴팁 표시
    await js(`document.querySelector('main button[title^="제네시스 투핸드소드"]')?.click()`)
    await sleep(450)
    await shotFit('p08-equipment-tooltip', { maxFullHeight: 1180 })
  }

  // ════════════════════════════════════════════════════════════════
  // 09. 캐릭터 스펙 (CharacterSpec)
  // ════════════════════════════════════════════════════════════════
  await clickNav('캐릭터 스펙')
  await sleep(500)
  await clickButtonText('새로고침', 'main')
  await sleep(1000)
  if (process.env.ONLY_NEW !== '1') {
    await shotFit('p09-spec-stat', { maxFullHeight: 1180 })

    // 09-1. V매트릭스 탭
    await clickButtonText('V매트릭스', 'main')
    await sleep(500)
    await shotFit('p09-spec-vmatrix', { maxFullHeight: 1180 })

    // 09-2. 헥사(HEXA) 탭
    await clickButtonText('헥사', 'main')
    await sleep(500)
    await shotFit('p09-spec-hexa', { maxFullHeight: 1180 })

    // 09-3. 심볼 탭
    await clickButtonText('심볼', 'main')
    await sleep(500)
    await shotFit('p09-spec-symbol', { maxFullHeight: 1180 })

    // 09-4. 유니온 탭
    await clickButtonText('유니온', 'main')
    await sleep(500)
    await shotFit('p09-spec-union', { maxFullHeight: 1180, maxSnapHeight: 1080 })

    // 09-5. 어빌리티 탭
    await clickButtonText('어빌리티', 'main')
    await sleep(450)
    await shotFit('p09-spec-ability', { maxFullHeight: 1180 })
  }

  await clickButtonText('세트 효과', 'main')
  await sleep(450)
  // 세트효과 카드 모두 펼치기
  await js(`(() => {
    const btns = [...document.querySelectorAll('main .divide-y button')]
    btns.forEach(b => b.click())
  })()`)
  await sleep(450)
  await shotFit('p09-spec-set-effect', { maxFullHeight: 1220 })

  if (process.env.ONLY_NEW !== '1') {
    await clickButtonText('링크 스킬', 'main')
    await sleep(450)
    await shotFit('p09-spec-link-skill', { maxFullHeight: 1180 })
  }

  // ════════════════════════════════════════════════════════════════
  // 10. 캐릭터 히스토리 (CharacterHistoryPage)
  // ════════════════════════════════════════════════════════════════
  await clickNav('캐릭터 히스토리')
  await sleep(1500)
  await shotFit('p10-history-main', { height: 960, scrollTop: 0 })

  // 10-1. 전투력, 유니온, 아티팩트 레벨 히스토리 차트
  await shotFit('p10-history-combat-union', { height: 1040, scrollTop: 580 })

  if (process.env.ONLY_NEW !== '1') {
    // 10-2. 최근 7일 단기 성장 추이 필터
    await js(`document.querySelector('main')?.scrollTo(0, 0)`)
    await sleep(200)
    await clickButtonText('7일', 'main')
    await sleep(1000)
    await shotFit('p10-history-7d', { maxFullHeight: 1180 })
  }

  // ════════════════════════════════════════════════════════════════
  // 11. 강화 기록 (EnhanceHistory)
  // ════════════════════════════════════════════════════════════════
  await clickNav('강화 기록')
  await sleep(1600)
  if (process.env.ONLY_NEW !== '1') {
    await shotFit('p11-enhance-main', { maxSnapHeight: 1040 })

    // 11-1. 스타포스 아이템별 요약 뷰
    await clickButtonText('아이템별', 'main', true)
    await sleep(500)
    await shotFit('p11-enhance-sf-summary', { maxFullHeight: 1180, maxSnapHeight: 1040 })

    // 11-2. 스타포스 확률 비교 뷰
    await clickButtonText('확률 비교', 'main', true)
    await sleep(500)
    await shotFit('p11-enhance-sf-prob', { maxFullHeight: 1180, maxSnapHeight: 1040 })

    // 11-3. 잠재능력 탭
    await clickButtonText('잠재능력', 'main', true)
    await sleep(1400)
    await shotFit('p11-enhance-potential', { maxFullHeight: 1180, maxSnapHeight: 1040 })
  }

  // 11-4. 큐브 사용내역 탭
  await clickButtonText('큐브', 'main', true)
  await sleep(1400)
  await shotFit('p11-enhance-cube', { maxFullHeight: 1180, maxSnapHeight: 1040 })

  // ════════════════════════════════════════════════════════════════
  // 15. 새소식 (EventsPage — 4개 탭)
  // ════════════════════════════════════════════════════════════════
  await captureEventsPage()

  // ════════════════════════════════════════════════════════════════
  // 12. 설정 (Settings)
  // ════════════════════════════════════════════════════════════════
  await clickNav('설정')
  await sleep(400)
  if (process.env.ONLY_NEW !== '1') {
    await clickButtonText('계정', 'main', true)
    await sleep(500)
    await shotFit('p12-settings-account', { maxFullHeight: 1180, maxSnapHeight: 1040 })

    // 12-1. 프로필 편집 모달 (별빛 배경 & 정예 모험가 칭호 선택)
    await clickButtonText('프로필 편집', 'main')
    await sleep(500)
    await shotFit('p12-settings-profile-edit', { modal: true })
    await closeTopModal()

    // 12-2. 출석·펫 탭
    await clickButtonText('출석·펫', 'main', true)
    await sleep(500)
    await shotFit('p12-settings-pet', { maxFullHeight: 1180, maxSnapHeight: 1060 })

    // 12-3. 퀘스트 탭
    await clickButtonText('퀘스트', 'main', true)
    await sleep(500)
    await shotFit('p12-settings-quest', { maxFullHeight: 1180, maxSnapHeight: 1060 })

    // 12-4. 업적 탭 & 업적 전체 보기 (보스 도감 포함)
    await clickButtonText('업적', 'main', true)
    await sleep(500)
    await clickButtonText('업적 전체 보기', 'main')
    await sleep(600)
    await shotFit('p12-settings-achievement', { modal: true })
    await closeTopModal()

    // 12-5. 목표 자산 탭 & 화면 탭
    await clickButtonText('목표 자산', 'main', true)
    await sleep(450)
    await shotFit('p12-settings-goal', { maxFullHeight: 1180 })

    await clickButtonText('화면', 'main', true)
    await sleep(450)
    await shotFit('p12-settings-display', { maxFullHeight: 1180, maxSnapHeight: 1060 })

    // 12-6. 알림 탭 (Desktop Notifications)
    await clickButtonText('알림', 'main', true)
    await sleep(450)
    await shotFit('p12-settings-notification', { maxFullHeight: 1180, maxSnapHeight: 1060 })
  }

  // 12-7. 정보 탭
  await clickButtonText('정보', 'main', true)
  await sleep(450)
  await shotFit('p12-settings-info', { maxFullHeight: 1180, maxSnapHeight: 1060 })

  console.log('All 15 pages and detailed screenshots captured successfully!')
  app.exit(0)
}

seedAppData()

app.whenReady().then(() => {
  session.defaultSession.webRequest.onBeforeRequest(
    { urls: ['http://*/*', 'https://*/*'] },
    (_details, callback) => callback({ cancel: true })
  )
  runCapture().catch((err) => {
    console.error('Capture failed:', err)
    app.exit(1)
  })
})

require(path.join(REPO, 'out/main/index.js'))
