import { describe, expect, it } from 'vitest'
import type { CharacterBossEntry, ResetType } from '@shared/types'
import { BOSS_MAP, CHARACTER_WEEKLY_BOSS_LIMIT } from '@shared/bossRegistry'
import { getMaxPartySize } from './bossData'
import {
  FIXED_BOSS_PRESETS,
  applyFixedPreset,
  presetBossesFromEntries,
  presetIncome,
  presetIncomeByCycle,
  type FixedBossPreset
} from './fixedBossPresets'

const lineup = (preset: FixedBossPreset): string[] =>
  preset.bosses.map(
    (boss) => `${boss.difficulty} ${boss.name}${boss.partySize > 1 ? ` ${boss.partySize}인` : ''}`
  )
const byName = (name: string): FixedBossPreset => {
  const preset = FIXED_BOSS_PRESETS.find((item) => item.name === name)
  if (!preset) throw new Error(`프리셋 없음: ${name}`)
  return preset
}

describe('고정 보스 프리셋 (영상 환산 4만~12만 보스 구간 16개)', () => {
  it('16개 라인, 모두 주간 보스 12마리 (보스마다 한 난이도, 인원은 최대 인원 이하), 검은 마법사는 맨 뒤', () => {
    expect(FIXED_BOSS_PRESETS.map((preset) => preset.name)).toEqual([
      '이적자솔',
      '이카링솔',
      '이벨솔',
      '노적자솔',
      '익스우솔',
      '노카링솔',
      '노카링솔 노림2인',
      '하카링2인',
      '노벨솔',
      '카칼솔',
      '카칼솔 익검솔',
      '하적솔',
      '익적3인',
      '노유솔',
      '하림솔',
      '하벨솔'
    ])
    for (const preset of FIXED_BOSS_PRESETS) {
      const weekly = preset.bosses.filter((boss) => boss.resetType === 'weekly')
      expect(weekly, preset.name).toHaveLength(CHARACTER_WEEKLY_BOSS_LIMIT)
      expect(new Set(preset.bosses.map((boss) => boss.name)).size).toBe(preset.bosses.length)
      for (const boss of preset.bosses) {
        expect(boss.partySize).toBeLessThanOrEqual(getMaxPartySize(boss.name, boss.difficulty))
      }
      expect(preset.bosses[preset.bosses.length - 1].name).toBe('검은 마법사')
    }
  })

  it('환산은 영상 값(최소치)이고 라인 순으로 올라간다', () => {
    expect(FIXED_BOSS_PRESETS.map((preset) => preset.cut)).toEqual([
      '4.05만',
      '4.7만',
      '5만',
      '5.83만',
      '7.06만',
      '7.65만',
      '8.13만',
      '9.1만',
      '9.22만',
      '9.72만',
      '10.21만',
      '11.2만',
      '11.43만',
      '11.82만',
      '12.21만',
      '12.64만'
    ])
    const values = FIXED_BOSS_PRESETS.map((preset) => Number(preset.cut.replace('만', '')))
    expect(values).toEqual([...values].sort((a, b) => a - b))
  })

  it('검은 마법사: 하드 솔격 → 익스트림 4인 → 3인 → 2인 → 솔격', () => {
    const blackMage = FIXED_BOSS_PRESETS.map((preset) => lineup(preset).at(-1))
    expect(blackMage).toEqual([
      '하드 검은 마법사',
      '하드 검은 마법사',
      '하드 검은 마법사',
      '익스트림 검은 마법사 4인',
      '익스트림 검은 마법사 3인',
      '익스트림 검은 마법사 3인',
      '익스트림 검은 마법사 2인',
      '익스트림 검은 마법사 2인',
      '익스트림 검은 마법사 2인',
      '익스트림 검은 마법사 2인',
      ...Array(6).fill('익스트림 검은 마법사')
    ])
  })

  it('남는 자리는 솔격 상한 아래 보스를 결정 가격 높은 순으로 채운다', () => {
    // 이적자솔: 이적자·하세렌·이칼 + 아래 보스 9마리 (하드 데미안·카오스 파풀라투스까지)
    expect(lineup(byName('이적자솔'))).toEqual(
      expect.arrayContaining(['하드 데미안', '카오스 파풀라투스', '하드 선택받은 세렌'])
    )
    // 이벨솔: 카파풀·하드 데미안이 빠진다
    expect(lineup(byName('이벨솔'))).not.toContain('카오스 파풀라투스')
    expect(lineup(byName('이벨솔'))).not.toContain('하드 데미안')
    // 노적자솔: 익스트림 스우 2인이면 하드 스우는 넣지 않는다
    expect(lineup(byName('노적자솔'))).toEqual(
      expect.arrayContaining(['익스트림 스우 2인', '노멀 찬란한 흉성 2인', '카오스 더스크'])
    )
    expect(lineup(byName('노적자솔'))).not.toContain('하드 스우')
    expect(lineup(byName('노적자솔'))).not.toContain('하드 루시드')
    // 본캐 라인: 익스우·하드 진 힐라·하드 듄켈(·하드 윌)
    expect(lineup(byName('노카링솔'))).toEqual(
      expect.arrayContaining(['익스트림 스우', '하드 진 힐라', '하드 듄켈', '하드 윌'])
    )
    expect(lineup(byName('하벨솔'))).toEqual(
      expect.arrayContaining(['익스트림 스우', '하드 진 힐라', '하드 듄켈'])
    )
    expect(lineup(byName('하벨솔'))).not.toContain('하드 윌')
  })

  it('영상의 솔격·2인·3인 구성 그대로', () => {
    expect(lineup(byName('익스우솔'))).toEqual(
      expect.arrayContaining(['익스트림 스우', '노멀 찬란한 흉성 2인', '노멀 림보 3인'])
    )
    expect(lineup(byName('노카링솔'))).toEqual(
      expect.arrayContaining([
        '노멀 카링',
        '노멀 찬란한 흉성',
        '노멀 벨로나 2인',
        '카오스 감시자 칼로스 2인',
        '노멀 림보 3인',
        '익스트림 선택받은 세렌 3인',
        '하드 최초의 대적자 3인',
        '노멀 발드릭스 3인'
      ])
    )
    expect(lineup(byName('노카링솔 노림2인'))).toContain('노멀 림보 2인')
    expect(lineup(byName('하카링2인'))).toEqual(
      expect.arrayContaining(['하드 카링 2인', '하드 림보 3인', '하드 찬란한 흉성 3인'])
    )
    expect(lineup(byName('카칼솔 익검솔'))).toEqual(
      expect.arrayContaining(['카오스 감시자 칼로스', '노멀 유피테르 2인', '하드 발드릭스 3인'])
    )
    expect(lineup(byName('하적솔'))).toEqual(
      expect.arrayContaining([
        '익스트림 선택받은 세렌',
        '하드 카링',
        '하드 최초의 대적자',
        '익스트림 감시자 칼로스 3인'
      ])
    )
    expect(lineup(byName('익적3인'))).toContain('익스트림 최초의 대적자 3인')
    expect(lineup(byName('노유솔'))).toEqual(
      expect.arrayContaining(['노멀 유피테르', '익스트림 감시자 칼로스 2인'])
    )
    expect(lineup(byName('하림솔'))).toEqual(
      expect.arrayContaining(['하드 림보', '하드 찬란한 흉성', '하드 벨로나 2인'])
    )
    expect(lineup(byName('하벨솔'))).toEqual(
      expect.arrayContaining([
        '하드 벨로나',
        '익스트림 최초의 대적자 2인',
        '하드 유피테르 3인',
        '익스트림 카링 3인'
      ])
    )
  })
})

describe('고정 프리셋 적용', () => {
  const entry = (bossKey: string, extra: Partial<CharacterBossEntry> = {}): CharacterBossEntry => ({
    bossKey,
    partySize: 1,
    isCleared: false,
    clearedAt: null,
    clearState: 'pending',
    ...extra
  })
  const resetTypeOf = (key: string): ResetType | undefined => BOSS_MAP.get(key)?.resetType

  it('일간은 그대로, 주간은 프리셋으로, 월간은 프리셋에 없으면 그대로 두고, 같은 보스는 클리어 기록을 잇는다', () => {
    const current = [
      entry('자쿰__노멀'),
      entry('진 힐라__하드', {
        isCleared: true,
        clearedAt: '2026-10-30T01:00:00.000Z',
        clearState: 'cleared',
        partySize: 2
      }),
      entry('카링__노멀'),
      entry('검은 마법사__하드', { manualLockMonth: '2026-10' })
    ]
    // 월간 보스가 없는 프리셋이면 지금 월간 보스를 그대로 둔다
    const weeklyOnly = {
      ...byName('이적자솔'),
      bosses: byName('이적자솔').bosses.filter((boss) => boss.resetType !== 'monthly')
    }
    const result = applyFixedPreset(current, weeklyOnly, resetTypeOf)
    const keys = result.map((item) => item.bossKey)
    expect(result.find((item) => item.bossKey === '검은 마법사__하드')).toMatchObject({
      manualLockMonth: '2026-10',
      partySize: 1
    })
    expect(keys).not.toContain('카링__노멀')
    expect(result.find((item) => item.bossKey === '진 힐라__하드')).toMatchObject({
      clearState: 'cleared',
      partySize: 1
    })
    expect(result.filter((item) => resetTypeOf(item.bossKey) === 'weekly')).toHaveLength(12)
    expect(keys).toContain('자쿰__노멀')
  })

  it('프리셋에 검은 마법사가 있으면 월간 보스도 프리셋으로 바꾼다 (같은 난이도면 잠금을 잇고 인원만)', () => {
    const kept = applyFixedPreset(
      [entry('검은 마법사__하드', { manualLockMonth: '2026-10', partySize: 3 })],
      byName('이적자솔'),
      resetTypeOf
    )
    expect(kept.find((item) => item.bossKey === '검은 마법사__하드')).toMatchObject({
      manualLockMonth: '2026-10',
      partySize: 1
    })
    const result = applyFixedPreset([entry('검은 마법사__하드')], byName('노적자솔'), resetTypeOf)
    expect(result.find((item) => item.bossKey.startsWith('검은 마법사'))).toMatchObject({
      bossKey: '검은 마법사__익스트림',
      partySize: 4
    })
    expect(result.some((item) => item.bossKey === '검은 마법사__하드')).toBe(false)
  })
})

describe('내 프리셋을 간편 프리셋 카드 모양으로', () => {
  const entry = (bossKey: string, partySize = 1): CharacterBossEntry => ({
    bossKey,
    partySize,
    isCleared: false,
    clearedAt: null,
    clearState: 'pending'
  })

  it('주간(1인 수익 높은 순) → 일간 → 월간 순으로, 모르는 보스는 빼고 1인 수익은 주간·월간만', () => {
    const bosses = presetBossesFromEntries([
      entry('검은 마법사__하드', 3),
      entry('자쿰__노멀'),
      entry('진 힐라__하드'),
      entry('카링__이지', 2),
      entry('없는 보스__노멀')
    ])
    expect(bosses.map((boss) => `${boss.name} ${boss.partySize}`)).toEqual([
      '카링 2',
      '진 힐라 1',
      '자쿰 1',
      '검은 마법사 3'
    ])
    const expected = bosses
      .filter((boss) => boss.resetType !== 'daily')
      .reduce((sum, boss) => sum + boss.price / boss.partySize, 0)
    expect(presetIncome(bosses)).toBe(expected)
  })

  it('수익을 주간·월간으로 나눈다 (월간은 인원으로 나누고, 일간은 넣지 않는다)', () => {
    const bosses = presetBossesFromEntries([
      entry('검은 마법사__하드', 3),
      entry('자쿰__노멀'),
      entry('진 힐라__하드'),
      entry('카링__이지', 2)
    ])
    const price = (key: string): number => BOSS_MAP.get(key)!.price
    const { weekly, monthly, month } = presetIncomeByCycle(bosses)
    expect(weekly).toBe(price('진 힐라__하드') + price('카링__이지') / 2)
    expect(monthly).toBe(price('검은 마법사__하드') / 3)
    expect(month).toBe(weekly * 4 + monthly)
    expect(presetIncome(bosses)).toBe(weekly + monthly)
    expect(presetIncomeByCycle([])).toEqual({ weekly: 0, monthly: 0, month: 0 })
  })
})
