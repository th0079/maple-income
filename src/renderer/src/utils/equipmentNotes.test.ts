import { describe, expect, it } from 'vitest'
import type { EquipItem, EquipmentNoteSnapshot } from '@shared/types'
import {
  EQUIPMENT_SLOT_LABELS,
  SNAPSHOT_REFRESH_DUE_MS,
  buildEquipmentSlotMap,
  cleanItemMemos,
  formatCombatPowerShort,
  getEquipmentMemoEntries,
  isSnapshotRefreshDue,
  summarizeEquipmentPreset
} from './equipmentNotes'

function makeItem(slot: string, name: string): EquipItem {
  return {
    item_equipment_part: slot,
    item_equipment_slot: slot,
    item_name: name,
    item_icon: `https://example.com/${slot}.png`,
    item_description: null,
    item_total_option: {},
    item_base_option: {},
    potential_option_grade: '레전드리',
    additional_potential_option_grade: null,
    potential_option_1: null,
    potential_option_2: null,
    potential_option_3: null,
    additional_potential_option_1: null,
    additional_potential_option_2: null,
    additional_potential_option_3: null,
    scroll_upgrade: '0',
    cuttable_count: '255',
    scroll_resilience_count: '0',
    soul_name: null,
    soul_option: null,
    starforce: '22'
  }
}

describe('equipmentNotes', () => {
  it('빈 메모와 앞뒤 공백을 정리한다', () => {
    expect(
      cleanItemMemos({
        무기: '  해방 무기 직작 예정 ',
        모자: '   ',
        칭호: '\n이벤트 칭호 만료 전 교체\n'
      })
    ).toEqual({
      무기: '해방 무기 직작 예정',
      칭호: '이벤트 칭호 만료 전 교체'
    })
  })

  it('스냅샷 메모 목록을 장비창 슬롯 순서대로 정렬해 반환한다', () => {
    const items = [makeItem('무기', '제네시스 투핸드소드'), makeItem('모자', '에테르넬 나이트헬름')]
    const slotMap = buildEquipmentSlotMap(items)
    expect(slotMap.get('무기')?.item_name).toBe('제네시스 투핸드소드')

    const snapshot: EquipmentNoteSnapshot = {
      id: 's1',
      characterId: 'c1',
      characterName: '아델',
      name: '보스 세팅',
      snapshotDate: '2026-11-23',
      items,
      title: {
        title_name: '킹 오브 루타비스',
        title_icon: 'https://example.com/title.png',
        title_description: null,
        date_expire: null,
        date_option_expire: null
      },
      itemMemos: {
        칭호: '옵션 만료 확인',
        무기: '보보공 3줄',
        모자: '쿨감 -2초 교체 목표'
      },
      createdAt: '2026-11-23T00:00:00.000Z',
      updatedAt: '2026-11-23T00:00:00.000Z',
      refreshedAt: '2026-11-23T00:00:00.000Z'
    }

    const entries = getEquipmentMemoEntries(snapshot)
    expect(entries.map((entry) => entry.slot)).toEqual(['모자', '무기', '칭호'])
    expect(entries[1].itemName).toBe('제네시스 투핸드소드')
    expect(entries[2].itemName).toBe('킹 오브 루타비스')
  })

  it('얼굴장식·눈장식·보조무기·어깨장식 슬롯 라벨을 전체 이름으로 반환한다', () => {
    expect(EQUIPMENT_SLOT_LABELS['얼굴장식']).toBe('얼굴장식')
    expect(EQUIPMENT_SLOT_LABELS['눈장식']).toBe('눈장식')
    expect(EQUIPMENT_SLOT_LABELS['보조무기']).toBe('보조무기')
    expect(EQUIPMENT_SLOT_LABELS['어깨장식']).toBe('어깨장식')
  })

  it('마지막 API 갱신 시각이 30일을 넘으면 갱신 필요로 판정한다', () => {
    const baseTime = Date.parse('2026-11-23T00:00:00.000Z')
    const snapshot: EquipmentNoteSnapshot = {
      id: 's1',
      characterId: 'c1',
      characterName: '아델',
      name: '현재 세팅',
      snapshotDate: '2026-11-23',
      items: [],
      itemMemos: {},
      createdAt: '2026-11-23T00:00:00.000Z',
      updatedAt: '2026-11-23T00:00:00.000Z',
      refreshedAt: '2026-11-23T00:00:00.000Z'
    }

    expect(isSnapshotRefreshDue(snapshot, baseTime + SNAPSHOT_REFRESH_DUE_MS - 1000)).toBe(false)
    expect(isSnapshotRefreshDue(snapshot, baseTime + SNAPSHOT_REFRESH_DUE_MS)).toBe(true)
  })

  it('프리셋 장비의 총 스타포스·메획/아획·시드링을 요약한다', () => {
    const ring: EquipItem = {
      ...makeItem('반지1', '리스트레인트 링'),
      starforce: '0',
      special_ring_level: 4
    }
    const accessory: EquipItem = {
      ...makeItem('귀고리', '에스텔라 이어링'),
      starforce: '22',
      potential_option_1: '메소 획득량 : +20%',
      potential_option_2: '아이템 드롭률 : +20%',
      additional_potential_option_2: '메소 획득량 +5%'
    }
    const weapon = makeItem('무기', '제네시스 투핸드소드')

    expect(summarizeEquipmentPreset([ring, accessory, weapon])).toEqual({
      itemCount: 3,
      totalStarforce: 44,
      mesoDropRate: 25,
      itemDropRate: 20,
      seedRingName: '리스트레인트 링 Lv.4',
      reserveRingName: null
    })
    expect(summarizeEquipmentPreset([])).toEqual({
      itemCount: 0,
      totalStarforce: 0,
      mesoDropRate: 0,
      itemDropRate: 0,
      seedRingName: null,
      reserveRingName: null
    })
  })

  it('예비 특수 반지는 시드링과 따로 요약한다 (예비 칸이 먼저 와도 시드링은 착용 반지)', () => {
    const reserve: EquipItem = {
      ...makeItem('예비 특수 반지', '컨티뉴어스 링'),
      special_ring_level: 6
    }
    const host: EquipItem = {
      ...makeItem('반지1', '리스트레인트 링'),
      special_ring_level: 6
    }
    expect(summarizeEquipmentPreset([reserve, host])).toMatchObject({
      seedRingName: '리스트레인트 링 Lv.6',
      reserveRingName: '컨티뉴어스 링 Lv.6'
    })
    // 칸을 연 반지가 4레벨 미만이면 예비 반지를 보여 주지 않는다
    expect(summarizeEquipmentPreset([reserve, { ...host, special_ring_level: 3 }])).toMatchObject({
      seedRingName: '리스트레인트 링 Lv.3',
      reserveRingName: null
    })
  })

  it('전투력을 만 단위 이하 버림과 조/억/만 올림 규칙으로 포맷한다', () => {
    expect(formatCombatPowerShort(0)).toBe('-')
    expect(formatCombatPowerShort(-100)).toBe('-')
    expect(formatCombatPowerShort(9500)).toBe('9500')
    expect(formatCombatPowerShort(123_456_789)).toBe('1억 2345만')
    expect(formatCombatPowerShort(1_000_000_000_000)).toBe('1조')
  })
})
