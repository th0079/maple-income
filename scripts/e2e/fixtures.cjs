// E2E 가짜 데이터: 캐릭터·스케줄러 응답·시각. 실제 계정·API 키·넥슨 API를 쓰지 않는다.

// 2026-10-08(목) 01:18 KST — 주간 초기화 직후 (가상 시각으로 고정해 언제 돌려도 같은 결과가 나오게 한다)
const VIRTUAL_NOW = '2026-10-07T16:18:00.000Z'
// 마지막 주간 초기화를 지난주로 두어, 앱을 켜면 Main이 2026-10-01 주차를 결산하고 초기화하게 한다
const LAST_WEEKLY_RESET = '2026-10-01T15:00:04.710Z'
const SETTLED_WEEK_KEY = '2026-10-01'
const LAST_WEEK_CLEAR = '2026-10-06T10:00:00.000Z'
const BLACK_MAGE_LAST_WEEK_CLEAR = '2026-10-05T08:52:38.823Z'
const BLACK_MAGE = '검은 마법사__하드'

// [앱 보스 키, 스케줄러 표기 이름, 스케줄러 난이도]
const WEEKLY_BOSSES = [
  ['스우__하드', '스우', 'hard'],
  ['데미안__하드', '데미안', 'hard'],
  ['루시드__하드', '루시드', 'hard'],
  ['윌__하드', '윌', 'hard'],
  ['더스크__카오스', '더스크', 'chaos'],
  ['진 힐라__하드', '진 힐라', 'hard'],
  ['듄켈__하드', '듄켈', 'hard'],
  ['선택받은 세렌__하드', '선택받은 세렌', 'hard'],
  ['감시자 칼로스__노멀', '감시자 칼로스', 'normal'],
  ['카링__이지', '카링', 'easy'],
  ['최초의 대적자__노멀', '최초의 대적자', 'normal'],
  ['벨로나__이지', '벨로나', 'easy']
]
const WEEKLY_KEYS = WEEKLY_BOSSES.map(([key]) => key)
// 스케줄러가 이번 주 처치로 알려 주는 보스 (전체 응답 캐릭터)
const API_CLEARED_KEYS = ['루시드__하드', '더스크__카오스', '진 힐라__하드', '듄켈__하드']

const NAMES = {
  full: 'E2E전체',
  stale: 'E2E미갱신A',
  manualMark: 'E2E미갱신B',
  apiFailure: 'E2E미갱신C'
}

function entry(bossKey, overrides = {}) {
  return {
    bossKey,
    partySize: 1,
    isCleared: false,
    clearedAt: null,
    clearState: 'pending',
    ...overrides
  }
}

function lastWeekCleared(bossKey) {
  return entry(bossKey, { isCleared: true, clearedAt: LAST_WEEK_CLEAR, clearState: 'cleared' })
}

function character(index, name, bosses, extra = {}) {
  return {
    id: `e2e-character-${index}`,
    name,
    ocid: `e2e-ocid-${index}`,
    worldName: '스카니아',
    className: '히어로',
    level: 285,
    avatarUrl: null,
    guildName: null,
    bossMode: 'auto',
    lastSchedulerSyncedAt: '2026-10-07T13:00:00.000Z',
    bosses,
    ...extra
  }
}

// 주간 초기화 전에 지난주 처치를 남긴, 캐시샵 입장 전(스케줄러 미갱신) 캐릭터
function staleCharacter(index, name) {
  return character(
    index,
    name,
    [
      ...WEEKLY_KEYS.map(lastWeekCleared),
      entry(BLACK_MAGE, {
        isCleared: true,
        clearedAt: BLACK_MAGE_LAST_WEEK_CLEAR,
        clearState: 'locked'
      })
    ],
    {
      // 자동으로 바꾸던 때(지난주)의 수동 목록. 검은 마법사는 지난달 수동 잠금이 남은 오래된 상태
      manualBossBackup: {
        weekKey: SETTLED_WEEK_KEY,
        savedAt: '2026-10-02T00:00:00.000Z',
        bosses: [
          ...WEEKLY_KEYS.map((key) => entry(key)),
          entry(BLACK_MAGE, { manualLockMonth: '2026-09' })
        ]
      }
    }
  )
}

function buildCharacters() {
  return [
    character(1, NAMES.full, [
      ...WEEKLY_KEYS.map((key) =>
        key === '스우__하드' || key === '데미안__하드' ? lastWeekCleared(key) : entry(key)
      ),
      entry(BLACK_MAGE, { isCleared: true, clearState: 'locked', manualLockMonth: '2026-10' })
    ]),
    staleCharacter(2, NAMES.stale),
    staleCharacter(3, NAMES.manualMark),
    staleCharacter(4, NAMES.apiFailure)
  ]
}

function schedulerBoss(name, difficulty, cycle, listOrder, registered, complete) {
  return {
    content_name: name,
    difficulty,
    cycle,
    list_order_no: listOrder,
    registration_flag: String(registered),
    complete_flag: String(complete)
  }
}

function schedulerResponse(name, bossContents, weeklyLimit) {
  return {
    date: '2026-10-08T00:00+09:00',
    character_name: name,
    world_name: '스카니아',
    character_level: 285,
    character_class: '히어로',
    daily_contents: [],
    weekly_contents: [],
    boss_contents: bossContents,
    weekly_boss_clear_count: bossContents.filter(
      (b) => b.cycle === 'bossWeekly' && b.complete_flag === 'true'
    ).length,
    weekly_boss_clear_limit_count: weeklyLimit
  }
}

const BLACK_MAGE_ENTRIES = (complete) => [
  schedulerBoss('검은 마법사', 'hard', 'bossMonthly', 52, true, complete),
  schedulerBoss('검은 마법사', 'extreme', 'bossMonthly', 53, false, false)
]

// 갱신된 캐릭터의 전체 응답: 일간·주간·월간 보스가 모두 오고 등록·처치 여부가 붙는다
function fullResponse(name) {
  return schedulerResponse(
    name,
    [
      schedulerBoss('자쿰', 'easy', 'bossDaily', 1, false, false),
      schedulerBoss('자쿰', 'chaos', 'bossWeekly', 3, false, false),
      ...WEEKLY_BOSSES.map(([key, bossName, difficulty], index) =>
        schedulerBoss(
          bossName,
          difficulty,
          'bossWeekly',
          10 + index,
          true,
          API_CLEARED_KEYS.includes(key)
        )
      ),
      ...BLACK_MAGE_ENTRIES(true)
    ],
    12
  )
}

// 주간 초기화 후 캐시샵에 들어가기 전 응답 (2026-10-08 실제 관찰): 월간 보스만 오고 주간 한도는 0
function monthlyOnlyResponse(name) {
  return schedulerResponse(name, BLACK_MAGE_ENTRIES(true), 0)
}

// 수동 → 자동 전환 검증용: 주간은 스우만 등록돼 있고 처치 여부만 바꾼다
function suuOnlyResponse(name, suuCleared) {
  return schedulerResponse(
    name,
    [
      schedulerBoss('스우', 'hard', 'bossWeekly', 10, true, suuCleared),
      ...BLACK_MAGE_ENTRIES(true)
    ],
    12
  )
}

function buildSchedulerFixtures(characters) {
  return Object.fromEntries(
    characters.map((c) => [
      c.ocid,
      c.name === NAMES.full ? fullResponse(c.name) : monthlyOnlyResponse(c.name)
    ])
  )
}

// 드롭 아이템 시세 목록 (보관함 시나리오). 경매장 수수료 5%를 떼면 19억
const DROP_ITEMS = [{ id: 'e2e-belt', name: '몽환의 벨트', price: 2_000_000_000 }]

function basicResponse(c) {
  return {
    date: null,
    character_name: c.name,
    world_name: c.worldName,
    character_gender: '남',
    character_class: c.className,
    character_class_level: '6',
    character_level: c.level,
    character_exp: 0,
    character_exp_rate: '0.000',
    character_guild_name: null,
    character_image: '',
    character_date_create: '2020-01-01T00:00+09:00',
    access_flag: 'true',
    liberation_quest_clear_flag: 'true'
  }
}

module.exports = {
  VIRTUAL_NOW,
  LAST_WEEKLY_RESET,
  SETTLED_WEEK_KEY,
  LAST_WEEK_CLEAR,
  BLACK_MAGE,
  BLACK_MAGE_LAST_WEEK_CLEAR,
  WEEKLY_KEYS,
  API_CLEARED_KEYS,
  NAMES,
  buildCharacters,
  buildSchedulerFixtures,
  monthlyOnlyResponse,
  suuOnlyResponse,
  basicResponse,
  DROP_ITEMS
}
