import { describe, expect, it } from 'vitest'
import { dailyQuestsOn } from './quests'
import {
  EMPTY_PROGRESS,
  accountLevelInfo,
  effectiveTotalXp,
  MAX_LEVEL,
  PETS,
  applyAchievementsToProgress,
  applyAttendance,
  applyPillSkinSelection,
  applyQuestActionToProgress,
  applyTitleSelection,
  TOWNS,
  applyPetPreference,
  attendanceXp,
  townsUnlockedBetween,
  currentStreak,
  currentWeekAttendance,
  describeLevelChange,
  nextWeeklyBonus,
  getLevelInfo,
  parseUserProgress,
  petsUnlockedBetween,
  resolveActivePet,
  resolveActiveTown,
  resolveTown,
  totalXpForLevel,
  xpToNextLevel,
  type UserProgress
} from './attendance'

function attend(dates: string[], start: UserProgress = EMPTY_PROGRESS): UserProgress {
  return dates.reduce((progress, date) => applyAttendance(progress, date).progress, start)
}

describe('출석 경험치', () => {
  it('기본 40 XP에 연속 2일째부터 하루 +8, 보너스는 최대 +80', () => {
    expect(attendanceXp(1)).toBe(40)
    expect(attendanceXp(2)).toBe(48)
    expect(attendanceXp(5)).toBe(72)
    expect(attendanceXp(11)).toBe(120)
    expect(attendanceXp(100)).toBe(120)
  })

  it('첫 출석은 연속 1일, 40 XP', () => {
    const result = applyAttendance(EMPTY_PROGRESS, '2026-10-06')
    expect(result).toMatchObject({ checkedIn: true, gainedXp: 40 })
    expect(result.progress).toMatchObject({
      totalXp: 40,
      streak: 1,
      bestStreak: 1,
      attendanceDays: 1,
      lastAttendanceDate: '2026-10-06'
    })
  })

  it('다음 날 출석하면 연속이 이어지고 보너스가 붙는다 (월말·연말도 이어진다)', () => {
    const progress = attend(['2026-12-30', '2026-12-31', '2027-01-01'])
    expect(progress).toMatchObject({ streak: 3, totalXp: 40 + 48 + 56, attendanceDays: 3 })
  })

  it('같은 날 다시 출석하면 아무것도 바뀌지 않는다', () => {
    const once = attend(['2026-10-06'])
    const again = applyAttendance(once, '2026-10-06')
    expect(again).toEqual({ progress: once, checkedIn: false, gainedXp: 0, weeklyBonusXp: 0 })
  })

  it('하루라도 빠지면 연속은 1일부터, 최고 연속은 남는다', () => {
    const progress = attend(['2026-10-01', '2026-10-02', '2026-10-03', '2026-10-05'])
    expect(progress).toMatchObject({ streak: 1, bestStreak: 3, attendanceDays: 4 })
    // 목요일(10-01)부터 같은 주 3일째(10-03)에 주간 출석 보너스 +80
    expect(progress.totalXp).toBe(40 + 48 + (56 + 80) + 40)
  })

  it('마지막 출석보다 이른 날짜(시계를 되돌림)나 잘못된 날짜는 무시한다', () => {
    const progress = attend(['2026-10-06'])
    expect(applyAttendance(progress, '2026-10-05').checkedIn).toBe(false)
    expect(applyAttendance(progress, '2026/10/07').checkedIn).toBe(false)
  })

  it('한 주(목요일 초기화)에 3일째·5일째 출석하면 주간 보너스 +80씩, 다음 주는 다시 센다', () => {
    // 2026-10-08(목) ~ 10-14(수)가 한 주, 주말(10-10·11)은 빠진다
    let progress = EMPTY_PROGRESS
    const bonuses: number[] = []
    for (const date of ['2026-10-08', '2026-10-09', '2026-10-12', '2026-10-13', '2026-10-14']) {
      const result = applyAttendance(progress, date)
      bonuses.push(result.weeklyBonusXp)
      progress = result.progress
    }
    expect(bonuses).toEqual([0, 0, 80, 0, 80])
    expect(progress).toMatchObject({ attendanceWeekKey: '2026-10-08', weekAttendanceDays: 5 })
    // 목·금 출석 후 주말 빠짐 → 연속은 끊겨도 주간 보너스는 받는다
    expect(progress.totalXp).toBe(40 + 48 + (40 + 80) + 48 + (56 + 80))

    const nextWeek = applyAttendance(progress, '2026-10-15')
    expect(nextWeek).toMatchObject({ weeklyBonusXp: 0, gainedXp: 64 })
    expect(nextWeek.progress).toMatchObject({
      attendanceWeekKey: '2026-10-15',
      weekAttendanceDays: 1
    })
  })

  it('이번 주 출석 일수와 다음 주간 보너스', () => {
    const progress = attend(['2026-10-08', '2026-10-09', '2026-10-12'])
    expect(currentWeekAttendance(progress, '2026-10-14')).toBe(3)
    expect(currentWeekAttendance(progress, '2026-10-15')).toBe(0)
    expect(currentWeekAttendance(EMPTY_PROGRESS, '2026-10-14')).toBe(0)
    expect(nextWeeklyBonus(0)).toEqual({ days: 3, xp: 80 })
    expect(nextWeeklyBonus(3)).toEqual({ days: 5, xp: 80 })
    expect(nextWeeklyBonus(5)).toBeNull()
  })

  it('보이는 연속 일수는 어제까지 출석했으면 유지, 그보다 오래면 0', () => {
    const progress = attend(['2026-10-04', '2026-10-05'])
    expect(currentStreak(progress, '2026-10-05')).toBe(2)
    expect(currentStreak(progress, '2026-10-06')).toBe(2)
    expect(currentStreak(progress, '2026-10-07')).toBe(0)
    expect(currentStreak(EMPTY_PROGRESS, '2026-10-07')).toBe(0)
  })
})

describe('레벨', () => {
  it('Lv1→2는 50 XP, 한 레벨마다 25씩 더 필요하다', () => {
    expect(xpToNextLevel(1)).toBe(50)
    expect(xpToNextLevel(2)).toBe(75)
    expect(getLevelInfo(0)).toEqual({ level: 1, xpIntoLevel: 0, xpForNextLevel: 50 })
    expect(getLevelInfo(49)).toEqual({ level: 1, xpIntoLevel: 49, xpForNextLevel: 50 })
    expect(getLevelInfo(50)).toEqual({ level: 2, xpIntoLevel: 0, xpForNextLevel: 75 })
    expect(getLevelInfo(50 + 75 + 10)).toEqual({ level: 3, xpIntoLevel: 10, xpForNextLevel: 100 })
  })

  it('레벨이 막 된 순간의 누적 경험치', () => {
    expect(totalXpForLevel(1)).toBe(0)
    expect(totalXpForLevel(2)).toBe(50)
    expect(totalXpForLevel(4)).toBe(50 + 75 + 100)
    for (const level of [1, 5, 13, 20, 50]) {
      expect(getLevelInfo(totalXpForLevel(level))).toMatchObject({ level, xpIntoLevel: 0 })
      expect(getLevelInfo(totalXpForLevel(level) - 1).level).toBe(Math.max(1, level - 1))
    }
    expect(totalXpForLevel(0)).toBe(0)
    expect(totalXpForLevel(1000)).toBe(totalXpForLevel(MAX_LEVEL))
  })

  it('최고 레벨에서 멈춘다', () => {
    expect(getLevelInfo(Number.MAX_SAFE_INTEGER)).toEqual({
      level: MAX_LEVEL,
      xpIntoLevel: 0,
      xpForNextLevel: 0
    })
  })
})

describe('관리자 등급', () => {
  const admin: UserProgress = { ...EMPTY_PROGRESS, totalXp: 2390, admin: true }

  it('저장 파일에 admin: true일 때만 켜지고, 쌓인 경험치는 그대로 둔다', () => {
    expect(parseUserProgress({ admin: true, totalXp: 2390 })).toMatchObject({
      admin: true,
      totalXp: 2390
    })
    expect(parseUserProgress({ admin: 'true' }).admin).toBe(false)
    expect(parseUserProgress({}).admin).toBe(false)
  })

  it('계정 레벨을 최고 레벨로 보고, 경험치가 더 많으면 그 값을 쓴다', () => {
    expect(effectiveTotalXp(admin)).toBe(totalXpForLevel(MAX_LEVEL))
    expect(accountLevelInfo(admin).level).toBe(MAX_LEVEL)
    expect(effectiveTotalXp({ totalXp: 999_999, admin: true })).toBe(999_999)
    expect(accountLevelInfo({ ...admin, admin: false }).level).toBe(getLevelInfo(2390).level)
  })

  it('펫·마을·레벨 보상 배경을 모두 연다', () => {
    const lastPet = PETS[PETS.length - 1]
    const lastTown = TOWNS[TOWNS.length - 1]
    expect(resolveActivePet(admin).id).toBe(lastPet.id)
    expect(resolveActiveTown(admin).id).toBe(lastTown.id)
    expect(applyPetPreference(admin, { selectedPetId: lastPet.id }).selectedPetId).toBe(lastPet.id)
    expect(applyPetPreference(admin, { selectedTownId: lastTown.id }).selectedTownId).toBe(
      lastTown.id
    )
    expect(applyPillSkinSelection(admin, 'golden').selectedPillSkinId).toBe('golden')
    expect(parseUserProgress({ ...admin, selectedPillSkinId: 'golden' }).selectedPillSkinId).toBe(
      'golden'
    )
  })
})

describe('펫', () => {
  const atLevel = (level: number): UserProgress => {
    let totalXp = 0
    for (let l = 1; l < level; l += 1) totalXp += xpToNextLevel(l)
    return { ...EMPTY_PROGRESS, totalXp }
  }

  it('마을도 해금 레벨 오름차순이고 id가 겹치지 않는다', () => {
    const levels = TOWNS.map((town) => town.unlockLevel)
    expect([...levels].sort((a, b) => a - b)).toEqual(levels)
    expect(new Set(TOWNS.map((town) => town.id)).size).toBe(TOWNS.length)
  })

  it('해금 레벨은 오름차순이고 첫 펫은 Lv1부터 있다', () => {
    expect(PETS[0].unlockLevel).toBe(1)
    const levels = PETS.map((pet) => pet.unlockLevel)
    expect([...levels].sort((a, b) => a - b)).toEqual(levels)
    expect(new Set(PETS.map((pet) => pet.id)).size).toBe(PETS.length)
  })

  it('레벨이 오르며 새로 해금된 펫을 찾는다', () => {
    expect(petsUnlockedBetween(2, 3).map((pet) => pet.id)).toEqual(['orange-mushroom'])
    expect(petsUnlockedBetween(3, 3)).toEqual([])
    expect(petsUnlockedBetween(1, 13).map((pet) => pet.id)).toEqual([
      'slime',
      'orange-mushroom',
      'ribbon-pig',
      'stump',
      'evil-eye',
      'wild-boar',
      'pepe'
    ])
  })

  it('페페와 핑크빈 사이에 커닝시티·아리안트·루디브리엄 몬스터가 해금된다', () => {
    expect(petsUnlockedBetween(14, 24).map((pet) => pet.name)).toEqual([
      '스티지',
      '모래토끼',
      '카투스',
      '팬더테니',
      '로보토이'
    ])
    expect(petsUnlockedBetween(24, 25).map((pet) => pet.id)).toEqual(['pink-bean'])
  })

  it('한 레벨에는 펫·마을이 하나씩만 열리고(Lv1 제외), 마을 몬스터는 마을보다 늦게 열린다', () => {
    const levels = [...PETS, ...TOWNS].map((item) => item.unlockLevel).filter((level) => level > 1)
    expect(new Set(levels).size).toBe(levels.length)
    const townLevel = (id: string): number => TOWNS.find((town) => town.id === id)!.unlockLevel
    const petLevel = (id: string): number => PETS.find((pet) => pet.id === id)!.unlockLevel
    expect(petLevel('stump')).toBeGreaterThan(townLevel('perion'))
    expect(petLevel('pepe')).toBeGreaterThan(townLevel('el-nath'))
    expect(petLevel('yeti')).toBeGreaterThan(townLevel('el-nath'))
    expect(petLevel('sand-rabbit')).toBeGreaterThan(townLevel('ariant'))
    expect(petLevel('cactus')).toBeGreaterThan(townLevel('ariant'))
    expect(petLevel('panda-teddy')).toBeGreaterThan(townLevel('ludibrium'))
    expect(petLevel('robo-toy')).toBeGreaterThan(townLevel('ludibrium'))
    for (const id of ['scuba-pepe', 'bubble-fish', 'pianus']) {
      expect(petLevel(id)).toBeGreaterThan(townLevel('aquarium'))
      expect(petLevel(id)).toBeLessThan(townLevel('leafre'))
    }
    for (const id of ['red-wyvern', 'blue-centaur', 'horntail']) {
      expect(petLevel(id)).toBeGreaterThan(townLevel('leafre'))
      expect(petLevel(id)).toBeLessThan(townLevel('mu-lung'))
    }
    for (const id of ['doraji', 'panda']) expect(petLevel(id)).toBeGreaterThan(townLevel('mu-lung'))
    expect(petLevel('evil-eye')).toBeGreaterThan(townLevel('ellinia'))
    expect(petLevel('wild-boar')).toBeGreaterThan(townLevel('perion'))
    expect(petLevel('stirge')).toBeGreaterThan(townLevel('kerning-city'))
    expect(petLevel('lunar-pixie')).toBeGreaterThan(townLevel('orbis'))
    expect(petLevel('homunculus')).toBeGreaterThan(townLevel('magatia'))
    expect(petLevel('memory-monk')).toBeGreaterThan(townLevel('temple-of-time'))
    expect(PETS[PETS.length - 1]).toMatchObject({ id: 'zakum', unlockLevel: MAX_LEVEL })
  })

  it('펫 28종, 마을 13곳이고 루디브리엄 다음은 아쿠아리움·리프레·무릉·오르비스·마가티아·시간의 신전 순이다', () => {
    expect(PETS).toHaveLength(28)
    expect(TOWNS).toHaveLength(13)
    expect(TOWNS.map((town) => town.id).slice(-7)).toEqual([
      'ludibrium',
      'aquarium',
      'leafre',
      'mu-lung',
      'orbis',
      'magatia',
      'temple-of-time'
    ])
    expect(petsUnlockedBetween(50, MAX_LEVEL).map((pet) => pet.name)).toEqual([
      '루나 픽시',
      '호문쿨루',
      '추억의 사제',
      '주니어 발록',
      '자쿰'
    ])
    for (const item of [...PETS, ...TOWNS]) expect(item.unlockLevel).toBeLessThanOrEqual(MAX_LEVEL)
    expect(petsUnlockedBetween(25, 50).map((pet) => pet.name)).toEqual([
      '스쿠버 페페',
      '버블피쉬',
      '피아누스',
      '레드 와이번',
      '블루 켄타우로스',
      '혼테일',
      '도라지',
      '판다'
    ])
  })

  it('고른 펫이 없거나 잠겨 있으면 해금한 펫 중 가장 높은 레벨 펫을 보여 준다', () => {
    expect(resolveActivePet(atLevel(1)).id).toBe('snail')
    expect(resolveActivePet(atLevel(4)).id).toBe('orange-mushroom')
    expect(resolveActivePet({ ...atLevel(4), selectedPetId: 'snail' }).id).toBe('snail')
    expect(resolveActivePet({ ...atLevel(4), selectedPetId: 'pink-bean' }).id).toBe(
      'orange-mushroom'
    )
  })

  it('해금한 펫만 고를 수 있고 표시 여부는 언제든 바꾼다', () => {
    expect(applyPetPreference(atLevel(3), { selectedPetId: 'orange-mushroom' }).selectedPetId).toBe(
      'orange-mushroom'
    )
    expect(() => applyPetPreference(atLevel(2), { selectedPetId: 'orange-mushroom' })).toThrow(
      '아직 해금하지 않은 펫입니다.'
    )
    expect(() => applyPetPreference(atLevel(99), { selectedPetId: 'dragon' })).toThrow()
    expect(applyPetPreference(EMPTY_PROGRESS, { petEnabled: false }).petEnabled).toBe(false)
    const townOff = applyPetPreference(EMPTY_PROGRESS, { townEnabled: false })
    expect(townOff).toMatchObject({ townEnabled: false, petEnabled: true })
  })
})

describe('마을', () => {
  it('레벨에 따라 헤네시스 → 페리온 → 커닝시티 → 엘리니아 → … → 무릉 → 오르비스 → 마가티아 → 시간의 신전으로 바뀐다', () => {
    expect(resolveTown(1).name).toBe('헤네시스')
    expect(resolveTown(3).name).toBe('헤네시스')
    expect(resolveTown(4).name).toBe('페리온')
    expect(resolveTown(6).name).toBe('페리온')
    expect(resolveTown(8).name).toBe('커닝시티')
    expect(resolveTown(9).name).toBe('엘리니아')
    expect(resolveTown(12).name).toBe('엘나스')
    expect(resolveTown(19).name).toBe('아리안트')
    expect(resolveTown(20).name).toBe('루디브리엄')
    expect(resolveTown(27).name).toBe('루디브리엄')
    expect(resolveTown(28).name).toBe('아쿠아리움')
    expect(resolveTown(35).name).toBe('리프레')
    expect(resolveTown(43).name).toBe('무릉')
    expect(resolveTown(54).name).toBe('무릉')
    expect(resolveTown(55).name).toBe('오르비스')
    expect(resolveTown(65).name).toBe('마가티아')
    expect(resolveTown(99).name).toBe('시간의 신전')
    expect(TOWNS[0].unlockLevel).toBe(1)
  })

  it('고른 마을이 없거나 잠겨 있으면 해금한 마을 중 가장 높은 레벨 마을', () => {
    const lv9 = { ...EMPTY_PROGRESS, totalXp: totalXpForLevel(9) }
    expect(resolveActiveTown(lv9).id).toBe('ellinia')
    expect(resolveActiveTown({ ...lv9, selectedTownId: 'henesys' }).id).toBe('henesys')
    expect(resolveActiveTown({ ...lv9, selectedTownId: 'ludibrium' }).id).toBe('ellinia')
  })

  it('해금한 마을만 고를 수 있다', () => {
    const lv4 = { ...EMPTY_PROGRESS, totalXp: totalXpForLevel(4) }
    expect(applyPetPreference(lv4, { selectedTownId: 'perion' }).selectedTownId).toBe('perion')
    expect(() => applyPetPreference(lv4, { selectedTownId: 'ellinia' })).toThrow(
      '아직 해금하지 않은 마을입니다.'
    )
    expect(() => applyPetPreference(lv4, { selectedTownId: 'atlantis' })).toThrow()
  })

  it('레벨이 오르며 새로 열린 마을을 찾는다', () => {
    expect(townsUnlockedBetween(3, 4).map((town) => town.name)).toEqual(['페리온'])
    expect(townsUnlockedBetween(4, 6)).toEqual([])
    expect(townsUnlockedBetween(6, 7).map((town) => town.name)).toEqual(['커닝시티'])
  })
})

describe('레벨 변화', () => {
  it('오르면 새로 열린, 내리면 다시 잠긴 펫·마을을 찾는다', () => {
    const up = describeLevelChange(3, 5)
    expect(up.pets.map((pet) => pet.name)).toEqual(['리본돼지'])
    expect(up.towns.map((town) => town.name)).toEqual(['페리온'])
    const down = describeLevelChange(5, 3)
    expect(down).toEqual(up)
    expect(describeLevelChange(6, 6)).toEqual({ pets: [], towns: [] })
  })
})

describe('저장 값 검사', () => {
  it('잘못된 값은 기본값으로 바꾼다', () => {
    expect(parseUserProgress(null)).toEqual(EMPTY_PROGRESS)
    expect(
      parseUserProgress({
        totalXp: -5,
        streak: 3.7,
        bestStreak: 1,
        attendanceDays: '10',
        lastAttendanceDate: 'yesterday',
        attendanceWeekKey: 'week',
        weekAttendanceDays: -2,
        petEnabled: 'no',
        townEnabled: 1,
        selectedPetId: 'dragon'
      })
    ).toEqual({ ...EMPTY_PROGRESS, streak: 3, bestStreak: 3 })
  })

  it('올바른 값은 그대로 둔다', () => {
    const saved = attend(['2026-10-05', '2026-10-06'])
    const withPet = {
      ...saved,
      petEnabled: false,
      townEnabled: false,
      selectedPetId: 'snail',
      selectedTownId: 'perion'
    }
    expect(parseUserProgress(JSON.parse(JSON.stringify(withPet)))).toEqual(withPet)
  })
})

describe('퀘스트·업적·칭호', () => {
  const NOW = '2026-10-08T03:00:00.000Z'

  it('퀘스트를 끝내면 경험치를 더하고, 이미 끝낸 퀘스트는 그대로 둔다', () => {
    const start = { ...EMPTY_PROGRESS, totalXp: 40 }
    const done = applyQuestActionToProgress(start, 'boss', '2026-10-08')
    expect(done.ids).toEqual(['daily-boss'])
    expect(done.gainedXp).toBe(20)
    expect(done.progress.totalXp).toBe(60)
    expect(done.progress.quests.dailyDone).toEqual(['daily-boss'])

    const again = applyQuestActionToProgress(done.progress, 'boss', '2026-10-08')
    expect(again).toEqual({ progress: done.progress, ids: [], gainedXp: 0 })
  })

  it('끝낸 퀘스트가 없어도 그 날 처음 한 행동이면 주간 일수를 남긴 새 기록을 돌려준다', () => {
    const day = Array.from({ length: 60 }, (_, offset) =>
      new Date(Date.UTC(2026, 9, 8 + offset)).toISOString().slice(0, 10)
    ).find((d) => !dailyQuestsOn(d).some((quest) => quest.action === 'record'))!
    const start = { ...EMPTY_PROGRESS, totalXp: 40 }
    const result = applyQuestActionToProgress(start, 'record', day)
    expect(result.ids).toEqual([])
    expect(result.progress).not.toBe(start)
    expect(result.progress.totalXp).toBe(40)
    expect(result.progress.quests.weekActionDays).toEqual({ record: 1 })
    expect(applyQuestActionToProgress(result.progress, 'record', day).progress).toBe(
      result.progress
    )
  })

  it('업적을 달성하면 경험치를 한 번만 더한다', () => {
    const first = applyAchievementsToProgress(EMPTY_PROGRESS, ['attendance-1'], NOW)
    expect(first.ids).toEqual(['attendance-1'])
    expect(first.progress.totalXp).toBe(20)
    expect(first.progress.achievements).toEqual({ 'attendance-1': NOW })
    const again = applyAchievementsToProgress(first.progress, ['attendance-1'], NOW)
    expect(again.progress).toBe(first.progress)
    expect(again.gainedXp).toBe(0)
  })

  it('달성한 업적만 칭호로 고를 수 있다', () => {
    const progress = { ...EMPTY_PROGRESS, achievements: { 'streak-7': NOW } }
    expect(applyTitleSelection(progress, 'streak-7').selectedTitleId).toBe('streak-7')
    expect(applyTitleSelection(progress, '').selectedTitleId).toBe('')
    expect(() => applyTitleSelection(progress, 'streak-30')).toThrow('아직 달성하지 않은 업적')
  })

  it('저장 값을 읽을 때 달성하지 않은 칭호는 뗀다', () => {
    const saved = {
      ...EMPTY_PROGRESS,
      achievements: { 'streak-7': NOW },
      selectedTitleId: 'streak-7'
    }
    expect(parseUserProgress(JSON.parse(JSON.stringify(saved)))).toEqual(saved)
    expect(parseUserProgress({ ...saved, achievements: {} }).selectedTitleId).toBe('')
  })
})

describe('프로필 배경 고르기', () => {
  const NOW = '2026-10-08T03:00:00.000Z'
  const withAchievements = (count: number): UserProgress => ({
    ...EMPTY_PROGRESS,
    achievements: Object.fromEntries(
      [
        'streak-3',
        'streak-7',
        'streak-14',
        'attendance-1',
        'attendance-7',
        'attendance-30',
        'quest-full-1',
        'quest-done-1',
        'drop-1',
        'settle-1',
        'ledger-1',
        'characters-1'
      ]
        .slice(0, count)
        .map((id) => [id, NOW])
    )
  })

  it('열린 배경만 고를 수 있고, 빈 값은 자동', () => {
    expect(applyPillSkinSelection(withAchievements(10), 'rare').selectedPillSkinId).toBe('rare')
    expect(applyPillSkinSelection(withAchievements(10), '').selectedPillSkinId).toBe('')
    expect(() => applyPillSkinSelection(withAchievements(9), 'rare')).toThrow('아직 열지 않은 배경')
    expect(() => applyPillSkinSelection(withAchievements(12), 'nope')).toThrow()
  })

  it('계정 레벨 보상 배경은 레벨이 닿아야 고를 수 있다', () => {
    const lv4 = { ...EMPTY_PROGRESS, totalXp: totalXpForLevel(4) }
    const lv5 = { ...EMPTY_PROGRESS, totalXp: totalXpForLevel(5) }
    expect(() => applyPillSkinSelection(lv4, 'spring')).toThrow('아직 열지 않은 배경')
    expect(applyPillSkinSelection(lv5, 'spring').selectedPillSkinId).toBe('spring')
    expect(parseUserProgress({ ...lv5, selectedPillSkinId: 'spring' }).selectedPillSkinId).toBe(
      'spring'
    )
    expect(parseUserProgress({ ...lv4, selectedPillSkinId: 'spring' }).selectedPillSkinId).toBe('')
  })

  it('저장 값을 읽을 때 잠긴 배경은 자동으로 되돌린다', () => {
    const saved = { ...withAchievements(10), selectedPillSkinId: 'rare' }
    expect(parseUserProgress(JSON.parse(JSON.stringify(saved))).selectedPillSkinId).toBe('rare')
    expect(parseUserProgress({ ...saved, achievements: {} }).selectedPillSkinId).toBe('')
  })
})
