import { apiCalls, resetFakeWindow, setVirtualNow, stubApi } from '../test/fakeWindow'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { EMPTY_PROGRESS, totalXpForLevel, type AttendanceCheckInResult } from '@shared/attendance'
import { EMPTY_QUEST_STATE, dailyQuestsOn } from '@shared/quests'
import { getWeekKeyFromIso } from '@shared/kstTime'
import { ACHIEVEMENTS } from '@shared/achievements'
import {
  achievementUnlockedMessage,
  checkInToday,
  levelChangeMessage,
  questCompletedMessage,
  reloadProgressFromOtherWindow,
  reportQuestAction,
  unlockAchievements,
  useProgressStore
} from './progressStore'
import { useNoticeStore } from './noticeStore'

function checkInReturns(result: AttendanceCheckInResult): void {
  stubApi('checkInAttendance', () => result)
}

beforeEach(() => {
  resetFakeWindow()
  useProgressStore.setState({ progress: EMPTY_PROGRESS, loaded: false })
  useNoticeStore.setState({ notices: [] })
})

describe('출석 체크 알림', () => {
  it('처음 출석하면 얻은 경험치와 연속 일수를 알린다', async () => {
    checkInReturns({
      progress: { ...EMPTY_PROGRESS, totalXp: 22, streak: 2, lastAttendanceDate: '2026-10-07' },
      checkedIn: true,
      gainedXp: 12,
      weeklyBonusXp: 0
    })
    await checkInToday()
    expect(useNoticeStore.getState().notices.map((n) => n.message)).toEqual([
      '출석 체크! +12 XP · 연속 2일째'
    ])
    expect(useProgressStore.getState()).toMatchObject({ loaded: true, progress: { totalXp: 22 } })
  })

  it('주간 출석 보너스를 받으면 함께 알린다', async () => {
    checkInReturns({
      progress: { ...EMPTY_PROGRESS, totalXp: 30, streak: 1, weekAttendanceDays: 3 },
      checkedIn: true,
      gainedXp: 30,
      weeklyBonusXp: 20
    })
    await checkInToday()
    expect(useNoticeStore.getState().notices.map((n) => n.message)).toEqual([
      '출석 체크! +30 XP · 연속 1일째 · 이번 주 3일 출석 보너스 +20 XP'
    ])
  })

  it('레벨이 오르면 새로 해금한 펫도 알린다', async () => {
    // Lv2(50 XP)에서 Lv3(125 XP)로: 주황 버섯 해금
    checkInReturns({
      progress: { ...EMPTY_PROGRESS, totalXp: 130, streak: 6 },
      checkedIn: true,
      gainedXp: 20,
      weeklyBonusXp: 0
    })
    await checkInToday()
    const messages = useNoticeStore.getState().notices.map((n) => n.message)
    expect(messages).toContain('레벨 업! Lv.3 · 새 펫 해금: 주황버섯')
  })

  it('레벨이 올라 마을이 바뀌면 새 마을도 알린다', async () => {
    // Lv3(210 XP)에서 Lv4(Lv4는 225 XP부터)로: 페리온
    checkInReturns({
      progress: { ...EMPTY_PROGRESS, totalXp: 236, streak: 9 },
      checkedIn: true,
      gainedXp: 26,
      weeklyBonusXp: 0
    })
    await checkInToday()
    const messages = useNoticeStore.getState().notices.map((n) => n.message)
    expect(messages).toContain('레벨 업! Lv.4 · 새 마을 해금: 페리온')
  })

  it('이미 출석했으면 알리지 않는다', async () => {
    checkInReturns({ progress: EMPTY_PROGRESS, checkedIn: false, gainedXp: 0, weeklyBonusXp: 0 })
    await checkInToday()
    expect(useNoticeStore.getState().notices).toEqual([])
  })
})

describe('출석 레벨 테스트 (개발 모드)', () => {
  it('레벨을 올리면 새로 열린 펫·마을을, 내리면 다시 잠긴 펫과 지금 마을을 알린다', async () => {
    useProgressStore.setState({
      loaded: true,
      progress: { ...EMPTY_PROGRESS, totalXp: totalXpForLevel(3) }
    })
    stubApi('testSetProgressLevel', (level) => ({
      ...EMPTY_PROGRESS,
      totalXp: totalXpForLevel(level as number)
    }))

    await useProgressStore.getState().setLevelForTest(5)
    expect(useProgressStore.getState().progress.totalXp).toBe(totalXpForLevel(5))
    await useProgressStore.getState().setLevelForTest(3)

    expect(useNoticeStore.getState().notices.map((n) => n.message)).toEqual([
      '[테스트] 레벨 업! Lv.5 · 새 펫 해금: 리본돼지 · 새 마을 해금: 페리온 · 새 프로필 배경 해금: 봄 새싹',
      '[테스트] 레벨 다운 Lv.3 · 다시 잠긴 펫: 리본돼지 · 다시 잠긴 마을: 페리온 · 다시 잠긴 프로필 배경: 봄 새싹'
    ])
  })

  it('바뀌는 것이 없으면 레벨만 알리고, 같은 레벨이면 알리지 않는다', () => {
    expect(levelChangeMessage(18, 19)).toBe('레벨 업! Lv.19')
    expect(levelChangeMessage(19, 18)).toBe('레벨 다운 Lv.18')
    expect(levelChangeMessage(6, 6)).toBe('')
  })

  it('되돌리면 테스트 전 기록을 다시 불러온다', async () => {
    const original = { ...EMPTY_PROGRESS, totalXp: 123, streak: 4 }
    stubApi('testRestoreProgress', () => ({ progress: original, restored: true }))
    expect(await useProgressStore.getState().restoreForTest()).toBe(true)
    expect(useProgressStore.getState().progress).toEqual(original)
  })
})

describe('퀘스트', () => {
  // 2026-10-08 12:00 KST
  const NOW_ISO = '2026-10-08T03:00:00.000Z'

  beforeEach(() => setVirtualNow(NOW_ISO))

  it('끝낸 퀘스트 이름과 경험치를 알린다', () => {
    expect(questCompletedMessage(['daily-boss'], 5)).toBe('퀘스트 완료! 보스 클리어 체크 +5 XP')
    expect(questCompletedMessage(['daily-hunt', 'weekly-full-days'], 25)).toBe(
      '퀘스트 완료! 사냥 기록, 오늘의 퀘스트 3일 완료 +25 XP'
    )
    expect(questCompletedMessage([], 0)).toBe('')
  })

  it('행동을 알리면 Main에 퀘스트를 기록하고 끝낸 퀘스트·레벨 업을 알린다', async () => {
    useProgressStore.setState({ loaded: true, progress: { ...EMPTY_PROGRESS, totalXp: 48 } })
    stubApi('completeQuest', () => ({
      progress: {
        ...EMPTY_PROGRESS,
        totalXp: 53,
        quests: { ...EMPTY_QUEST_STATE, dayKey: '2026-10-08', dailyDone: ['daily-boss'] }
      },
      ids: ['daily-boss'],
      gainedXp: 5
    }))
    reportQuestAction('boss')
    await vi.waitFor(() => expect(useNoticeStore.getState().notices).toHaveLength(2))
    expect(apiCalls).toEqual([{ method: 'completeQuest', args: ['boss'] }])
    expect(useNoticeStore.getState().notices.map((n) => n.message)).toEqual([
      '퀘스트 완료! 보스 클리어 체크 +5 XP',
      '레벨 업! Lv.2 · 새 펫 해금: 슬라임 · 새 프로필 배경 해금: 파스텔 구름'
    ])
    expect(useProgressStore.getState().progress.totalXp).toBe(53)
  })

  it('출석 정보를 불러오기 전이거나 오늘 이미 끝낸 퀘스트면 Main을 부르지 않는다', () => {
    reportQuestAction('boss')
    useProgressStore.setState({
      loaded: true,
      progress: {
        ...EMPTY_PROGRESS,
        quests: {
          ...EMPTY_QUEST_STATE,
          dayKey: '2026-10-08',
          dailyDone: ['daily-boss'],
          dayActions: ['boss'],
          weekKey: '2026-10-08'
        }
      }
    })
    reportQuestAction('boss')
    expect(apiCalls).toEqual([])
  })
})

describe('업적', () => {
  it('하나면 이름을, 여럿이면 개수와 앞의 셋을 알린다', () => {
    expect(achievementUnlockedMessage(['streak-7'], 20)).toBe('업적 달성! 일주일 개근 +20 XP')
    expect(achievementUnlockedMessage(['attendance-1', 'streak-7', 'drop-1', 'settle-1'], 50)).toBe(
      '업적 4개 달성! 첫 출석, 일주일 개근, 첫 드롭 외 1개 +50 XP'
    )
    expect(achievementUnlockedMessage(['nope'], 0)).toBe('')
  })

  it('새로 달성한 업적만 알리고, 이미 달성했으면 알리지 않는다', async () => {
    stubApi('unlockAchievements', (ids) => ({
      progress: { ...EMPTY_PROGRESS, totalXp: 10, achievements: { 'attendance-1': 'x' } },
      ids: (ids as string[]).filter((id) => id === 'attendance-1'),
      gainedXp: 10
    }))
    await unlockAchievements(['attendance-1'])
    expect(useNoticeStore.getState().notices.map((n) => n.message)).toEqual([
      '업적 달성! 첫 출석 +10 XP'
    ])
    stubApi('unlockAchievements', () => ({ progress: EMPTY_PROGRESS, ids: [], gainedXp: 0 }))
    await unlockAchievements(['attendance-1'])
    expect(useNoticeStore.getState().notices).toHaveLength(1)
  })
})

describe('다른 창에서 바뀐 출석·퀘스트', () => {
  // 일일 퀘스트 '사냥 기록'이 나오는 날 (2026-10-08부터 찾는다) 12:00 KST
  const HUNT_DAY = Array.from({ length: 60 }, (_, offset) =>
    new Date(Date.UTC(2026, 9, 8 + offset)).toISOString().slice(0, 10)
  ).find((day) => dailyQuestsOn(day).some((quest) => quest.id === 'daily-hunt'))!

  beforeEach(() => setVirtualNow(`${HUNT_DAY}T03:00:00.000Z`))

  it('사냥 위젯에서 끝낸 퀘스트를 메인 창에서 알린다', async () => {
    useProgressStore.setState({ loaded: true, progress: { ...EMPTY_PROGRESS, totalXp: 20 } })
    stubApi('getUserProgress', () => ({
      ...EMPTY_PROGRESS,
      totalXp: 40,
      quests: {
        ...EMPTY_QUEST_STATE,
        dayKey: HUNT_DAY,
        dailyDone: ['daily-hunt'],
        weekKey: getWeekKeyFromIso(HUNT_DAY)
      }
    }))
    await reloadProgressFromOtherWindow(true)
    expect(useNoticeStore.getState().notices.map((n) => n.message)).toEqual([
      '퀘스트 완료! 사냥 기록 +20 XP'
    ])
    expect(useProgressStore.getState().progress.totalXp).toBe(40)
  })

  it('알리지 않기로 했거나 새로 끝낸 퀘스트가 없으면 알리지 않는다', async () => {
    useProgressStore.setState({ loaded: true, progress: EMPTY_PROGRESS })
    stubApi('getUserProgress', () => ({ ...EMPTY_PROGRESS, selectedTitleId: '' }))
    await reloadProgressFromOtherWindow(true)
    stubApi('getUserProgress', () => ({
      ...EMPTY_PROGRESS,
      quests: { ...EMPTY_QUEST_STATE, dayKey: HUNT_DAY, dailyDone: ['daily-hunt'] }
    }))
    await reloadProgressFromOtherWindow(false)
    expect(useNoticeStore.getState().notices).toEqual([])
  })

  it('업적을 새로 달성하지 못했으면 진행 상태를 바꾸지 않는다', async () => {
    const progress = { ...EMPTY_PROGRESS, totalXp: 7 }
    useProgressStore.setState({ loaded: true, progress })
    stubApi('unlockAchievements', () => ({ progress: { ...progress }, ids: [], gainedXp: 0 }))
    await unlockAchievements(['attendance-1'])
    expect(useProgressStore.getState().progress).toBe(progress)
  })
})

describe('프로필 배경 해금 알림', () => {
  it('업적 수가 단계 기준을 넘으면 새 배경을 알린다', async () => {
    const ids = [
      'streak-3',
      'streak-7',
      'streak-14',
      'attendance-1',
      'attendance-7',
      'attendance-30',
      'quest-full-1',
      'quest-done-1',
      'drop-1',
      'settle-1'
    ]
    stubApi('unlockAchievements', () => ({
      progress: { ...EMPTY_PROGRESS, achievements: Object.fromEntries(ids.map((id) => [id, 'x'])) },
      ids: ids.slice(-2),
      gainedXp: 10
    }))
    await unlockAchievements(ids.slice(-2))
    expect(useNoticeStore.getState().notices.map((n) => n.message)).toEqual([
      '업적 2개 달성! 첫 드롭, 첫 결산 +10 XP',
      '새 프로필 배경 해금: 레어'
    ])
  })
})

describe('업적 테스트 (개발 모드)', () => {
  it('모두 달성하면 개수와 새로 열린 프로필 배경을, 모두 지우면 다시 잠긴 배경을 알린다', async () => {
    const all = Object.fromEntries(ACHIEVEMENTS.map((achievement) => [achievement.id, 'x']))
    stubApi('testSetAchievements', (mode) => ({
      ...EMPTY_PROGRESS,
      achievements: mode === 'all' ? all : {}
    }))
    useProgressStore.setState({ loaded: true, progress: EMPTY_PROGRESS })

    await useProgressStore.getState().setAchievementsForTest('all')
    expect(apiCalls).toContainEqual({ method: 'testSetAchievements', args: ['all'] })
    expect(useProgressStore.getState().progress.achievements).toEqual(all)
    await useProgressStore.getState().setAchievementsForTest('none')

    const skins =
      '레트로 픽셀, 레어, 연금술 설계도, 에픽, 사막의 신기루, 유니크, 심해 산호, 레전드리, 진홍 불꽃, 아케인, 프리즘 홀로그램, 어센틱, 시간의 회랑, 칠흑, 로열 벨벳, 광휘, 메이플 마스터'
    expect(useNoticeStore.getState().notices.map((n) => n.message)).toEqual([
      `[테스트] 업적 ${ACHIEVEMENTS.length}개 모두 달성 · 새 프로필 배경 해금: ${skins}`,
      `[테스트] 업적을 모두 지웠습니다 · 다시 잠긴 프로필 배경: ${skins}`
    ])
  })
})
