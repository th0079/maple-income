import { describe, expect, it } from 'vitest'
import type { UnionArtifactResponse, UnionRaiderResponse } from '@shared/types'
import {
  buildUnionStatBoard,
  getUnionArtifactPreset,
  getUnionExtendedStatMaxLevel,
  UNION_GRADE_STEPS,
  formatCrystalExpireDate,
  getUnionGradeStep,
  getUnionNextGradeProgress,
  getUnionStatePresetStats,
  groupUnionEffects,
  isArtifactCrystalActive,
  isBasicUnionStat,
  resolveUnionArtifact,
  resolveUnionStateStats
} from './unionInfo'

describe('유니온 등급 단계', () => {
  it('유니온 레벨로 등급과 공격대원 수를 찾는다', () => {
    expect(getUnionGradeStep(9729)).toEqual({
      grade: '그랜드 마스터 유니온 4',
      minLevel: 9500,
      raiderCount: 39
    })
    expect(getUnionGradeStep(500)?.raiderCount).toBe(9)
    expect(getUnionGradeStep(12500)?.grade).toBe('슈프림 유니온 5')
    expect(getUnionGradeStep(99999)?.raiderCount).toBe(45)
  })

  it('노비스 유니온 1 미만이거나 레벨을 모르면 null', () => {
    expect(getUnionGradeStep(499)).toBeNull()
    expect(getUnionGradeStep(null)).toBeNull()
    expect(getUnionGradeStep(undefined)).toBeNull()
  })

  it('등급표는 요구 레벨 오름차순이고 공격대원 수가 줄지 않는다', () => {
    for (let index = 1; index < UNION_GRADE_STEPS.length; index += 1) {
      expect(UNION_GRADE_STEPS[index].minLevel).toBeGreaterThan(
        UNION_GRADE_STEPS[index - 1].minLevel
      )
      expect(UNION_GRADE_STEPS[index].raiderCount).toBeGreaterThanOrEqual(
        UNION_GRADE_STEPS[index - 1].raiderCount
      )
    }
  })
})

describe('다음 유니온 등급 진행률', () => {
  it('다음 등급과 남은 레벨, 현재 구간 진행률을 돌려준다', () => {
    const result = getUnionNextGradeProgress(9729)
    expect(result?.next.grade).toBe('그랜드 마스터 유니온 5')
    expect(result?.next.raiderCount).toBe(40)
    expect(result?.remainingLevel).toBe(271)
    expect(result?.progress).toBeCloseTo(229 / 500)
  })

  it('등급 경계 레벨이면 진행률 0에서 시작한다', () => {
    const result = getUnionNextGradeProgress(8000)
    expect(result?.next.grade).toBe('그랜드 마스터 유니온 2')
    expect(result?.progress).toBe(0)
  })

  it('첫 등급 전에는 0부터 센다', () => {
    const result = getUnionNextGradeProgress(300)
    expect(result?.next.grade).toBe('노비스 유니온 1')
    expect(result?.remainingLevel).toBe(200)
    expect(result?.progress).toBeCloseTo(0.6)
  })

  it('최고 등급이거나 레벨을 모르면 null', () => {
    expect(getUnionNextGradeProgress(12500)).toBeNull()
    expect(getUnionNextGradeProgress(null)).toBeNull()
  })
})

describe('유니온 스탯 프리셋', () => {
  const raider: UnionRaiderResponse = {
    date: '2026-09-29T00:00+09:00',
    ouid: 'test-ouid',
    union_raider_stat: [],
    union_occupied_stat: [],
    union_inner_stat: [],
    union_block: [],
    use_preset_no: 2,
    union_state_stat: ['공격력 15 증가', '크리티컬 확률 40% 증가'],
    union_state_stat_preset: [
      { preset_no: 3, union_state_stat: [] },
      { preset_no: 2, union_state_stat: ['공격력 15 증가', '크리티컬 확률 40% 증가'] },
      { preset_no: 1, union_state_stat: ['STR 75 증가'] }
    ],
    union_max_point: 177
  }

  it('프리셋을 번호순으로 정렬하고 적용 중인 프리셋을 표시한다', () => {
    const view = resolveUnionStateStats(raider)
    expect(view.activePresetNo).toBe(2)
    expect(view.appliedStats).toEqual(['공격력 15 증가', '크리티컬 확률 40% 증가'])
    expect(view.presets.map((preset) => preset.presetNo)).toEqual([1, 2, 3])
    expect(view.presets.map((preset) => preset.isActive)).toEqual([false, true, false])
  })

  it('적용 중인 프리셋은 실제 적용 효과를, 나머지는 프리셋 내용을 보여준다', () => {
    const view = resolveUnionStateStats({
      ...raider,
      union_state_stat: ['공격력 15 증가', '크리티컬 확률 40% 증가', '버프 지속시간 2% 증가']
    })
    expect(getUnionStatePresetStats(view, 2)).toEqual([
      '공격력 15 증가',
      '크리티컬 확률 40% 증가',
      '버프 지속시간 2% 증가'
    ])
    expect(getUnionStatePresetStats(view, 1)).toEqual(['STR 75 증가'])
    expect(getUnionStatePresetStats(view, 3)).toEqual([])
  })

  it('프리셋 목록에 없는 번호면 적용 중인 효과를 보여준다', () => {
    const view = resolveUnionStateStats({ ...raider, union_state_stat_preset: [] })
    expect(getUnionStatePresetStats(view, null)).toEqual(raider.union_state_stat)
    expect(getUnionStatePresetStats(view, 7)).toEqual(raider.union_state_stat)
  })

  it('개편 전 응답처럼 새 필드가 없으면 빈 값으로 채운다', () => {
    const legacy = { ...raider } as Partial<UnionRaiderResponse>
    delete legacy.use_preset_no
    delete legacy.union_state_stat
    delete legacy.union_state_stat_preset
    expect(resolveUnionStateStats(legacy as UnionRaiderResponse)).toEqual({
      activePresetNo: null,
      appliedStats: [],
      presets: []
    })
    expect(resolveUnionStateStats(null)).toEqual({
      activePresetNo: null,
      appliedStats: [],
      presets: []
    })
  })
})

describe('유니온 스탯 분류', () => {
  it('주스탯·공마·최대 HP/MP는 기본 스탯이다', () => {
    expect(isBasicUnionStat('STR 75 증가')).toBe(true)
    expect(isBasicUnionStat('공격력 15 증가')).toBe(true)
    expect(isBasicUnionStat('마력 15 증가')).toBe(true)
    expect(isBasicUnionStat('최대HP 750 증가')).toBe(true)
    expect(isBasicUnionStat('최대 MP 750 증가')).toBe(true)
  })

  it('나머지는 확장 스탯이다', () => {
    expect(isBasicUnionStat('크리티컬 데미지 20.00% 증가')).toBe(false)
    expect(isBasicUnionStat('보스 몬스터 공격 시 데미지 40% 증가')).toBe(false)
    expect(isBasicUnionStat('일반 몬스터 공격 시 데미지 40% 증가')).toBe(false)
    expect(isBasicUnionStat('획득 경험치 10.0% 증가')).toBe(false)
    expect(isBasicUnionStat('버프 지속시간 2% 증가')).toBe(false)
  })
})

describe('공격대원 효과 묶기', () => {
  it('같은 문구를 묶어 많은 순, 동률은 처음 나온 순으로 정렬한다', () => {
    expect(
      groupUnionEffects([
        'LUK 100 증가',
        'STR 80 증가',
        '크리티컬 확률 4% 증가',
        'STR 80 증가',
        ' ',
        '크리티컬 확률 4% 증가',
        'STR 80 증가 '
      ])
    ).toEqual([
      { effect: 'STR 80 증가', count: 3 },
      { effect: '크리티컬 확률 4% 증가', count: 2 },
      { effect: 'LUK 100 증가', count: 1 }
    ])
  })
})

describe('아티팩트 크리스탈 유효 여부', () => {
  it("validity_flag '0'이 유효다", () => {
    expect(
      isArtifactCrystalActive({ validity_flag: '0', date_expire: '2026-10-27T15:50+09:00' })
    ).toBe(true)
    expect(
      isArtifactCrystalActive({ validity_flag: '1', date_expire: '2026-10-27T15:50+09:00' })
    ).toBe(false)
  })

  it("기간이 끝나 date_expire가 'expired'면 유효하지 않다", () => {
    expect(isArtifactCrystalActive({ validity_flag: '0', date_expire: 'expired' })).toBe(false)
  })

  it('유효 여부·기간이 응답에 없으면(2026-12-17 패치 뒤) 활성으로 본다', () => {
    expect(isArtifactCrystalActive({})).toBe(true)
    expect(isArtifactCrystalActive({ validity_flag: null, date_expire: null })).toBe(true)
  })

  it('유효 기간을 날짜만 잘라 보여준다', () => {
    expect(formatCrystalExpireDate('2026-10-27T15:50+09:00')).toBe('2026-10-27')
    expect(formatCrystalExpireDate('expired')).toBeNull()
    expect(formatCrystalExpireDate('')).toBeNull()
    expect(formatCrystalExpireDate(null)).toBeNull()
  })
})

describe('유니온 스탯 판 (게임 화면)', () => {
  const applied = [
    '크리티컬 데미지 20.00% 증가',
    'STR 15 증가',
    '공격력 15 증가',
    '획득 경험치 10.0% 증가',
    '크리티컬 확률 40% 증가',
    '일반 몬스터 공격 시 데미지 40% 증가'
  ]

  it('문구를 스탯별 레벨·수치로 바꾸고 게임 순서로 16칸을 만든다', () => {
    const board = buildUnionStatBoard(applied, 6200)
    expect(board.tiles.map((tile) => tile.definition.label)).toEqual([
      'STR',
      'DEX',
      'INT',
      'LUK',
      '공격력',
      '마력',
      '최대 HP',
      '최대 MP',
      '크리티컬 데미지',
      '보스 데미지',
      '방어율 무시',
      '크리티컬 확률',
      '버프 지속 시간',
      '일반몹 데미지',
      '획득 경험치',
      '상태 이상 내성'
    ])
    const byKey = Object.fromEntries(board.tiles.map((tile) => [tile.definition.key, tile]))
    expect(byKey.str).toMatchObject({ level: 3, maxLevel: 15, valueText: '15' })
    expect(byKey.pad).toMatchObject({ level: 15, valueText: '15' })
    expect(byKey.cd).toMatchObject({ level: 40, maxLevel: 40, valueText: '20.00%' })
    expect(byKey.exp).toMatchObject({ level: 40, valueText: '10.0%' })
    expect(byKey.normal).toMatchObject({ level: 40, valueText: '40%' })
    expect(byKey.boss).toMatchObject({ level: 0, valueText: '0%' })
    expect(byKey.asr).toMatchObject({ level: 0, valueText: '0' })
    expect(board.usedPoints).toBe(178)
    expect(board.unknown).toEqual([])
  })

  it('HP·MP·보스·방무·버프·내성 문구도 읽고, 모르는 문구는 따로 둔다', () => {
    const board = buildUnionStatBoard(
      [
        '최대 HP 2500 증가',
        '최대 MP 500 증가',
        '보스 몬스터 공격 시 데미지 12% 증가',
        '방어율 무시 5% 증가',
        '버프 지속시간 8% 증가',
        '상태 이상 내성 3 증가',
        '공격력/마력 25 증가'
      ],
      null
    )
    const byKey = Object.fromEntries(board.tiles.map((tile) => [tile.definition.key, tile]))
    expect(byKey.mhp.level).toBe(10)
    expect(byKey.mmp.level).toBe(2)
    expect(byKey.boss.level).toBe(12)
    expect(byKey.ignore.level).toBe(5)
    expect(byKey.buff.level).toBe(8)
    expect(byKey.asr.level).toBe(3)
    expect(byKey.pad.level).toBe(0)
    expect(board.unknown).toEqual(['공격력/마력 25 증가'])
  })

  it('확장 스탯 최대 레벨은 유니온 레벨로 열린다', () => {
    expect(getUnionExtendedStatMaxLevel(1999)).toBe(0)
    expect(getUnionExtendedStatMaxLevel(2000)).toBe(5)
    expect(getUnionExtendedStatMaxLevel(4500)).toBe(20)
    expect(getUnionExtendedStatMaxLevel(6000)).toBe(40)
    expect(getUnionExtendedStatMaxLevel(null)).toBe(40)
    // 레벨이 더 높게 찍혀 있으면 그 레벨을 최대로 본다
    expect(
      buildUnionStatBoard(['크리티컬 확률 30% 증가'], 4500).tiles.find(
        (tile) => tile.definition.key === 'cr'
      )?.maxLevel
    ).toBe(30)
  })
})

describe('유니온 아티팩트 프리셋 (2026-12-17 패치)', () => {
  const crystal = (name: string): UnionArtifactResponse['union_artifact_crystal'][number] => ({
    name,
    level: 5,
    crystal_option_name_1: '올스탯 증가',
    crystal_option_name_2: '데미지 증가',
    crystal_option_name_3: '메소 획득량 증가'
  })
  const artifact: UnionArtifactResponse = {
    date: '2026-12-18T00:00+09:00',
    union_artifact_effect: [{ name: '올스탯 150 증가', level: 10 }],
    union_artifact_crystal: [crystal('크리스탈 : 주황버섯')],
    union_artifact_remain_ap: 2,
    use_preset_no: 1,
    union_artifact_preset_1: {
      union_artifact_effect: [{ name: '올스탯 150 증가', level: 10 }],
      union_artifact_crystal: [crystal('크리스탈 : 주황버섯')],
      union_artifact_remain_ap: 2
    },
    union_artifact_preset_2: {
      union_artifact_effect: [{ name: '메소 획득량 12% 증가', level: 10 }],
      union_artifact_crystal: [crystal('크리스탈 : 슬라임')],
      union_artifact_remain_ap: 63
    },
    union_artifact_preset_3: null
  }

  it('적용 중인 프리셋과 고른 프리셋의 효과·크리스탈·남은 AP를 돌려준다', () => {
    const view = resolveUnionArtifact(artifact)
    expect(view.activePresetNo).toBe(1)
    expect(view.presets.map((preset) => [preset.presetNo, preset.isActive])).toEqual([
      [1, true],
      [2, false]
    ])
    expect(getUnionArtifactPreset(view, 1)).toBe(view.applied)
    expect(getUnionArtifactPreset(view, 2)).toMatchObject({
      effects: [{ name: '메소 획득량 12% 증가', level: 10 }],
      remainAp: 63
    })
    expect(getUnionArtifactPreset(view, 3)).toBe(view.applied)
  })

  it('최상위 값이 비면 적용 중인 칸의 값을 쓰고, 적용 중인 칸이 비어도 목록에 남긴다', () => {
    const emptyTop = resolveUnionArtifact({
      ...artifact,
      union_artifact_effect: null as never,
      union_artifact_crystal: null as never
    })
    expect(emptyTop.applied).toEqual(resolveUnionArtifact(artifact).applied)
    const emptySlot = resolveUnionArtifact({ ...artifact, union_artifact_preset_1: null })
    expect(emptySlot.presets.map((preset) => preset.presetNo)).toEqual([1, 2])
    expect(getUnionArtifactPreset(emptySlot, 1)).toBe(emptySlot.applied)
  })

  it('프리셋 정보가 없는 예전 응답이나 null 칸이면 적용 중인 값만 쓴다', () => {
    const old = resolveUnionArtifact({
      date: '2026-12-01T00:00+09:00',
      union_artifact_effect: [{ name: '올스탯 150 증가', level: 10 }],
      union_artifact_crystal: null as unknown as UnionArtifactResponse['union_artifact_crystal'],
      union_artifact_remain_ap: 0
    })
    expect(old.presets).toEqual([])
    expect(getUnionArtifactPreset(old, null)).toEqual({
      effects: [{ name: '올스탯 150 증가', level: 10 }],
      crystals: [],
      remainAp: 0
    })
    expect(resolveUnionArtifact(null).applied).toEqual({ effects: [], crystals: [], remainAp: 0 })
  })
})
