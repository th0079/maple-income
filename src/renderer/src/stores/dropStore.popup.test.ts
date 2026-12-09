import { apiCalls, resetFakeWindow, stubApi } from '../test/fakeWindow'
import { beforeEach, describe, expect, it } from 'vitest'
import type { WeeklyIncomeRecord } from '@shared/types'
import { useDropStore } from './dropStore'

function record(weekKey: string): WeeklyIncomeRecord {
  return {
    id: weekKey,
    weekKey,
    weekEnd: `${weekKey}T00:00:00.000Z`,
    crystalIncome: 1_000_000,
    dropIncome: 0,
    characterIncomes: []
  }
}

function stubLoad(history: WeeklyIncomeRecord[], pending: WeeklyIncomeRecord | null): void {
  stubApi('getDropItems', () => [])
  stubApi('getDropRecords', () => [])
  stubApi('getIncomeHistory', () => history)
  stubApi('getCharacters', () => [])
  stubApi('getPendingWeeklyResetRecord', () => pending)
}

function clearedPendingCalls(): number {
  return apiCalls.filter(
    (call) => call.method === 'setPendingWeeklyResetRecord' && call.args[0] === null
  ).length
}

beforeEach(() => {
  resetFakeWindow()
  useDropStore.setState({ resetScoreboard: null, loaded: false })
})

describe('주간 결산 팝업 (D1)', () => {
  it('앱이 꺼진 동안 지난 초기화의 결산도 다음 실행 때 팝업으로 보여 준다', async () => {
    // Main은 결산 기록과 대기 중 결산에 같은 주차를 함께 쓴다
    stubLoad([record('2026-09-17'), record('2026-09-10')], record('2026-09-17'))

    await useDropStore.getState().load()

    expect(useDropStore.getState().resetScoreboard?.weekKey).toBe('2026-09-17')
    expect(clearedPendingCalls()).toBe(0)
  })

  it('결산 기록에 더 최신 주차가 있으면 오래된 팝업으로 보고 지운다', async () => {
    stubLoad([record('2026-09-24'), record('2026-09-17')], record('2026-09-17'))

    await useDropStore.getState().load()

    expect(useDropStore.getState().resetScoreboard).toBeNull()
    expect(clearedPendingCalls()).toBe(1)
  })

  it('사용자가 닫으면 저장된 대기 결산도 지운다', async () => {
    stubLoad([record('2026-09-17')], record('2026-09-17'))
    await useDropStore.getState().load()

    useDropStore.getState().dismissScoreboard()
    await Promise.resolve()

    expect(useDropStore.getState().resetScoreboard).toBeNull()
    expect(clearedPendingCalls()).toBe(1)
  })
})
