import { beforeEach, describe, expect, it } from 'vitest'
import { createEmptyNotesData, type EquipItem, type NotesData } from '@shared/types'
import { apiCalls, resetFakeWindow, stubApi } from '../test/fakeWindow'
import { useNotesStore } from './notesStore'
import { getDashboardSpecGoals } from '../utils/specGoals'

function makeEquipItem(slot: string, name: string): EquipItem {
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

async function loadNotes(initial?: Partial<NotesData>): Promise<void> {
  stubApi('getNotesData', () => ({ ...createEmptyNotesData(), ...initial }))
  await useNotesStore.getState().load()
}

const state = (): ReturnType<typeof useNotesStore.getState> => useNotesStore.getState()

beforeEach(() => {
  resetFakeWindow()
  useNotesStore.setState({ data: createEmptyNotesData(), loaded: false })
  stubApi('setNotesData', () => undefined)
})

describe('notesStore', () => {
  it('자유 노트를 추가·수정·핀 고정·삭제하고 setNotesData로 저장한다', async () => {
    await loadNotes()

    const note = await state().addNote({ title: '보스 준비', content: '- [ ] 길축' })
    expect(state().data.notes).toHaveLength(1)
    expect(state().data.notes[0].title).toBe('보스 준비')

    await state().updateNote(note.id, { content: '- [x] 길축' })
    expect(state().data.notes[0].content).toBe('- [x] 길축')

    await state().togglePinNote(note.id)
    expect(state().data.notes[0].pinned).toBe(true)

    await state().removeNote(note.id)
    expect(state().data.notes).toHaveLength(0)

    const writes = apiCalls.filter((c) => c.method === 'setNotesData')
    expect(writes).toHaveLength(4)
  })

  it('보스 클리어 타임을 추가·수정(빈 메모·데미지 제거 포함)·삭제한다', async () => {
    await loadNotes()

    const rec = await state().addBossClearTime({
      characterId: 'c1',
      characterName: '아델',
      worldName: '스카니아',
      bossKey: '스우__하드',
      bossName: '스우',
      difficulty: '하드',
      clearTimeSeconds: 720,
      damageDealt: '00125000000000000',
      partySize: 1,
      clearedDate: '2026-11-23',
      memo: '노데카 클리어'
    })

    expect(state().data.bossClearTimes[0]).toMatchObject({
      characterName: '아델',
      bossName: '스우',
      clearTimeSeconds: 720,
      damageDealt: '125000000000000',
      memo: '노데카 클리어'
    })

    // damageDealt 미포함 부분 수정 시 기존 데미지 유지
    await state().updateBossClearTime(rec.id, { clearTimeSeconds: 650, memo: '   ' })
    expect(state().data.bossClearTimes[0].clearTimeSeconds).toBe(650)
    expect(state().data.bossClearTimes[0].damageDealt).toBe('125000000000000')
    expect(state().data.bossClearTimes[0].memo).toBeUndefined()

    // 빈 데미지를 넘기면 깔끔히 제거
    await state().updateBossClearTime(rec.id, { damageDealt: '' })
    expect(state().data.bossClearTimes[0].damageDealt).toBeUndefined()

    await state().removeBossClearTime(rec.id)
    expect(state().data.bossClearTimes).toHaveLength(0)
  })

  it('클리어 타임에 보스 파티를 연결하고, 연결을 끊으면 파티 이름도 지운다', async () => {
    await loadNotes()
    const rec = await state().addBossClearTime({
      characterId: 'c1',
      characterName: '아델',
      bossKey: '스우__하드',
      bossName: '스우',
      difficulty: '하드',
      clearTimeSeconds: 300,
      partySize: 3,
      partyId: 'p1',
      partyTitle: '  스우 하드 파티 ',
      clearedDate: '2026-11-29'
    })
    expect(rec).toMatchObject({ partyId: 'p1', partyTitle: '스우 하드 파티', partySize: 3 })

    // 파티 없이 넣으면 파티 이름도 남기지 않는다
    const solo = await state().addBossClearTime({
      characterId: 'c1',
      characterName: '아델',
      bossKey: '스우__하드',
      bossName: '스우',
      difficulty: '하드',
      clearTimeSeconds: 600,
      partyId: '',
      partyTitle: '남으면 안 됨',
      clearedDate: '2026-11-29'
    })
    expect(solo).not.toHaveProperty('partyId')
    expect(solo).not.toHaveProperty('partyTitle')

    await state().updateBossClearTime(rec.id, { partyId: '' })
    const updated = state().data.bossClearTimes.find((item) => item.id === rec.id)
    expect(updated).not.toHaveProperty('partyId')
    expect(updated).not.toHaveProperty('partyTitle')
  })

  it('착용 장비 스냅샷 메모를 저장하고, 장비 갱신 시에도 기존 슬롯별 메모를 유지한다', async () => {
    await loadNotes()

    const snapshot = await state().addEquipmentSnapshot({
      characterId: 'c1',
      characterName: '아델',
      worldName: '스카니아',
      name: '보스 프리셋 1',
      presetNo: 1,
      snapshotDate: '2026-11-20',
      items: [makeEquipItem('무기', '아케인셰이드 튜너'), makeEquipItem('모자', '에테르넬 헬름')],
      title: null,
      summaryMemo: '해방 2개월 남음'
    })

    await state().setEquipmentItemMemo(snapshot.id, '무기', '해방 후 교체 예정')
    await state().setEquipmentItemMemo(snapshot.id, '모자', '22성 목표')
    expect(state().data.equipmentSnapshots[0].itemMemos).toEqual({
      무기: '해방 후 교체 예정',
      모자: '22성 목표'
    })

    // 빈 문자열을 넣으면 해당 슬롯 메모가 깔끔히 제거된다
    await state().setEquipmentItemMemo(snapshot.id, '모자', '  ')
    expect(state().data.equipmentSnapshots[0].itemMemos).toEqual({
      무기: '해방 후 교체 예정'
    })

    // 장비를 새로 불러와 갱신해도 기존 메모와 요약 메모가 유지된다
    await state().refreshEquipmentSnapshot(snapshot.id, {
      snapshotDate: '2026-11-23',
      items: [makeEquipItem('무기', '제네시스 튜너')],
      title: null
    })

    const refreshed = state().data.equipmentSnapshots[0]
    expect(refreshed.snapshotDate).toBe('2026-11-23')
    expect(refreshed.items[0].item_name).toBe('제네시스 튜너')
    expect(refreshed.itemMemos).toEqual({ 무기: '해방 후 교체 예정' })
    expect(refreshed.summaryMemo).toBe('해방 2개월 남음')

    await state().renameEquipmentSnapshot(snapshot.id, '해방 완료 세팅')
    await state().updateEquipmentSnapshotSummary(snapshot.id, '')
    expect(state().data.equipmentSnapshots[0].name).toBe('해방 완료 세팅')
    expect(state().data.equipmentSnapshots[0].summaryMemo).toBeUndefined()

    await state().removeEquipmentSnapshot(snapshot.id)
    expect(state().data.equipmentSnapshots).toHaveLength(0)
  })

  it('스펙업 목표를 대시보드 목표로 등록하면 등록 시각을 남기고, 수정해도 유지하며, 해제하면 지운다', async () => {
    await loadNotes()
    const goal = await state().addSpecGoal({
      characterId: 'c1',
      characterName: '아델',
      title: '칠흑 4셋',
      estimatedCost: 300_0000_0000,
      priority: 'normal'
    })

    await state().setSpecGoalDashboard(goal.id, true)
    const registeredAt = state().data.specGoals[0].dashboardGoalAt
    expect(registeredAt).toBeTruthy()

    // 다시 등록해도 처음 등록 시각을 바꾸지 않는다
    await state().setSpecGoalDashboard(goal.id, true)
    expect(state().data.specGoals[0].dashboardGoalAt).toBe(registeredAt)

    await state().updateSpecGoal(goal.id, { memo: '경매장' })
    expect(state().data.specGoals[0].dashboardGoalAt).toBe(registeredAt)

    await state().setSpecGoalDashboard(goal.id, false)
    expect(state().data.specGoals[0].dashboardGoalAt).toBeUndefined()
    expect(state().data.specGoals[0].dashboardGoalOrder).toBeUndefined()
  })

  it('대시보드 목표는 등록할 때 맨 뒤 순서를 받고, 한 칸씩 옮길 수 있다', async () => {
    await loadNotes()
    const add = (title: string): Promise<{ id: string }> =>
      state().addSpecGoal({
        characterId: 'c1',
        characterName: '아델',
        title,
        estimatedCost: 10_0000_0000,
        priority: 'normal'
      })
    const a = await add('A')
    const b = await add('B')
    await state().setSpecGoalDashboard(a.id, true)
    await state().setSpecGoalDashboard(b.id, true)
    const order = (): string[] =>
      getDashboardSpecGoals(state().data.specGoals).map((goal) => goal.title)
    expect(order()).toEqual(['A', 'B'])

    await state().moveSpecGoalDashboard(b.id, -1)
    expect(order()).toEqual(['B', 'A'])

    // 끝에서 더 옮기면 그대로
    await state().moveSpecGoalDashboard(b.id, -1)
    expect(order()).toEqual(['B', 'A'])
  })

  it('스펙업 목표를 추가·수정(빈 비용·메모 제거)·완료 토글·삭제한다', async () => {
    await loadNotes()

    const goal = await state().addSpecGoal({
      characterId: 'c1',
      characterName: '아델',
      worldName: '스카니아',
      title: '에테르넬 상의 22성',
      category: '스타포스',
      estimatedCost: 150_0000_0000,
      priority: 'high',
      memo: '샤타포스 대기'
    })

    expect(state().data.specGoals[0]).toMatchObject({
      title: '에테르넬 상의 22성',
      category: '스타포스',
      estimatedCost: 150_0000_0000,
      priority: 'high',
      completed: false,
      memo: '샤타포스 대기'
    })

    await state().toggleSpecGoalComplete(goal.id)
    expect(state().data.specGoals[0].completed).toBe(true)
    expect(state().data.specGoals[0].completedAt).toBeTruthy()

    await state().toggleSpecGoalComplete(goal.id)
    expect(state().data.specGoals[0].completed).toBe(false)
    expect(state().data.specGoals[0].completedAt).toBeUndefined()

    await state().updateSpecGoal(goal.id, {
      estimatedCost: 0,
      memo: '   ',
      priority: 'low'
    })
    expect(state().data.specGoals[0].estimatedCost).toBeUndefined()
    expect(state().data.specGoals[0].memo).toBeUndefined()
    expect(state().data.specGoals[0].priority).toBe('low')

    await state().removeSpecGoal(goal.id)
    expect(state().data.specGoals).toHaveLength(0)
  })

  it('보스 파티 메모를 추가·수정(파티원 정리·캐릭터 해제)·삭제하고 구버전 notesData를 정규화한다', async () => {
    stubApi('getNotesData', () => ({
      notes: [],
      bossClearTimes: [],
      equipmentSnapshots: []
    }))
    await useNotesStore.getState().load()
    expect(state().data.specGoals).toEqual([])
    expect(state().data.bossParties).toEqual([])
    expect(state().data.savedPartyMembers).toEqual([])

    const party = await state().addBossParty({
      title: ' ',
      characterId: 'c1',
      characterName: '아델',
      worldName: '스카니아',
      bossKey: '선택받은 세렌__하드',
      bossName: '선택받은 세렌',
      difficulty: '하드',
      daysOfWeek: ['일', '목', '일'],
      time: '21:30',
      lootRule: '칠흑 N빵',
      members: [
        {
          name: ' 아델유저 ',
          className: '아델',
          level: 285,
          worldName: '스카니아',
          avatarUrl: 'https://example.com/a.png',
          role: '극딜',
          refreshedAt: '2026-11-23T10:00:00.000Z'
        },
        { name: '   ', className: '비숍' }
      ],
      memo: '디코 21시 20분 집합'
    })

    expect(state().data.bossParties[0]).toMatchObject({
      title: '선택받은 세렌 하드 파티',
      characterId: 'c1',
      dayOfWeek: '목',
      daysOfWeek: ['목', '일'],
      time: '21:30',
      lootRule: '칠흑 N빵',
      members: [
        {
          name: '아델유저',
          className: '아델',
          level: 285,
          worldName: '스카니아',
          avatarUrl: 'https://example.com/a.png',
          role: '극딜',
          refreshedAt: '2026-11-23T10:00:00.000Z'
        }
      ],
      memo: '디코 21시 20분 집합'
    })

    await state().updateBossParty(party.id, {
      characterId: '',
      daysOfWeek: [],
      time: '',
      lootRule: ' ',
      members: [
        {
          name: '비숍유저',
          className: '비숍',
          level: 280,
          worldName: '루나',
          avatarUrl: 'https://example.com/b.png'
        }
      ]
    })
    expect(state().data.bossParties[0].characterId).toBeUndefined()
    expect(state().data.bossParties[0].characterName).toBeUndefined()
    expect(state().data.bossParties[0].worldName).toBeUndefined()
    expect(state().data.bossParties[0].time).toBeUndefined()
    expect(state().data.bossParties[0].dayOfWeek).toBeUndefined()
    expect(state().data.bossParties[0].daysOfWeek).toBeUndefined()
    expect(state().data.bossParties[0].lootRule).toBeUndefined()
    expect(state().data.bossParties[0].members).toEqual([
      {
        name: '비숍유저',
        className: '비숍',
        level: 280,
        worldName: '루나',
        avatarUrl: 'https://example.com/b.png'
      }
    ])

    await state().removeBossParty(party.id)
    expect(state().data.bossParties).toHaveLength(0)
  })

  it('다중 보스 파티 저장·수정과 restoreNotesData 되돌리기를 지원한다', async () => {
    await loadNotes()

    const multiBosses = [
      { bossKey: '선택받은 세렌__하드', bossName: '선택받은 세렌', difficulty: '하드' as const },
      { bossKey: '감시자 칼로스__카오스', bossName: '감시자 칼로스', difficulty: '카오스' as const }
    ]
    const party = await state().addBossParty({
      title: '',
      bossKey: '선택받은 세렌__하드',
      bossName: '선택받은 세렌',
      difficulty: '하드',
      bosses: multiBosses,
      members: []
    })

    expect(party.title).toBe('선택받은 세렌 외 1종 파티')
    expect(party.bosses).toEqual(multiBosses)

    const updatedBosses = [
      { bossKey: '카링__노멀', bossName: '카링', difficulty: '노멀' as const },
      { bossKey: '림보__노멀', bossName: '림보', difficulty: '노멀' as const }
    ]
    await state().updateBossParty(party.id, { title: '', bosses: updatedBosses })
    expect(state().data.bossParties[0]).toMatchObject({
      title: '카링 외 1종 파티',
      bossKey: '카링__노멀',
      bossName: '카링',
      difficulty: '노멀',
      bosses: updatedBosses
    })

    // 다른 항목이 바뀌어도 지운 것만 되돌리고, 되돌린 항목이 이미 있으면 거부
    const before = state().data
    await state().removeBossParty(party.id)
    const after = state().data
    expect(after.bossParties).toHaveLength(0)

    await state().addNote({ title: '중간 변경' })
    const restored = await state().restoreNotesData(before, after)
    expect(restored).toBe(true)
    expect(state().data.bossParties).toHaveLength(1)
    expect(state().data.notes).toHaveLength(1)

    const rejected = await state().restoreNotesData(before, after)
    expect(rejected).toBe(false)
    expect(state().data.notes).toHaveLength(1)
  })

  it('제로 이미지는 같은 이미지를 쓰는 파티원과 저장한 파티원에만 넣는다', async () => {
    await loadNotes()
    const zeroLook = { alpha: null, beta: null, checkedThrough: '2026-12-23' }
    await state().savePartyMember({ name: '제로유저', className: '제로', avatarUrl: 'zero.png' })
    await state().savePartyMember({ name: '아델유저', className: '아델', avatarUrl: 'adele.png' })
    const before = state().data

    await state().setPartyMemberZeroLook('none.png', zeroLook)
    expect(state().data).toBe(before)

    await state().setPartyMemberZeroLook('zero.png', zeroLook)
    const looks = state().data.savedPartyMembers.map((member) => [member.name, member.zeroLook])
    expect(looks).toEqual([
      ['아델유저', undefined],
      ['제로유저', zeroLook]
    ])
  })

  it('개별 파티원을 저장·일괄 갱신·삭제하고 restoreNotesData로 되돌린다', async () => {
    await loadNotes()

    await state().savePartyMember({
      name: '아델유저',
      className: '아델',
      level: 285,
      worldName: '스카니아',
      role: '극딜'
    })
    await state().savePartyMember({
      name: '비숍유저',
      className: '비숍',
      level: 280,
      worldName: '루나'
    })
    expect(state().data.savedPartyMembers).toEqual([
      { name: '비숍유저', className: '비숍', level: 280, worldName: '루나' },
      { name: '아델유저', className: '아델', level: 285, worldName: '스카니아' }
    ])

    // 동일 이름 재저장 시 레벨/정보만 제자리 갱신
    await state().savePartyMember({
      name: '아델유저',
      className: '아델',
      level: 286,
      worldName: '스카니아'
    })
    expect(state().data.savedPartyMembers[1].level).toBe(286)

    // 일괄 갱신
    await state().updateSavedPartyMembers([
      {
        name: '비숍유저',
        className: '비숍',
        level: 281,
        worldName: '루나',
        refreshedAt: '2026-11-23T11:00:00.000Z'
      },
      {
        name: '아델유저',
        className: '아델',
        level: 286,
        worldName: '스카니아',
        refreshedAt: '2026-11-23T11:00:00.000Z'
      }
    ])
    expect(state().data.savedPartyMembers[0].level).toBe(281)
    expect(state().data.savedPartyMembers[0].refreshedAt).toBe('2026-11-23T11:00:00.000Z')

    // 삭제 및 되돌리기
    const before = state().data
    await state().removeSavedPartyMember('비숍유저')
    const after = state().data
    expect(after.savedPartyMembers.map((m) => m.name)).toEqual(['아델유저'])

    const restored = await state().restoreNotesData(before, after)
    expect(restored).toBe(true)
    expect(state().data.savedPartyMembers.map((m) => m.name)).toEqual(['비숍유저', '아델유저'])
  })
})

describe('링크 모음', () => {
  it('주소를 https로 맞춰 저장하고, 이름이 비면 짧은 주소, 묶음·메모는 다듬는다', async () => {
    await loadNotes()
    const link = await state().addLink({
      title: '  ',
      url: 'maplestory.nexon.com/News',
      category: ' 공식 ',
      memo: ''
    })
    expect(link).toMatchObject({
      title: 'maplestory.nexon.com/News',
      url: 'https://maplestory.nexon.com/News',
      category: '공식'
    })
    expect(link && 'memo' in link).toBe(false)
    expect(state().data.links).toHaveLength(1)
    expect(apiCalls.at(-1)?.method).toBe('setNotesData')
  })

  it('읽을 수 없는 주소는 저장하지 않는다', async () => {
    await loadNotes()
    expect(await state().addLink({ title: '로컬', url: 'localhost' })).toBeNull()
    expect(state().data.links).toEqual([])
  })

  it('고치면 만든 시각은 두고 칸을 바꾸며, 지운다', async () => {
    await loadNotes()
    const link = await state().addLink({ title: 'API', url: 'https://openapi.nexon.com' })
    if (!link) throw new Error('저장 실패')
    expect(
      await state().updateLink(link.id, {
        title: 'Open API',
        url: 'http://openapi.nexon.com/ko/',
        category: '개발'
      })
    ).toBe(true)
    expect(state().data.links[0]).toMatchObject({
      id: link.id,
      title: 'Open API',
      url: 'https://openapi.nexon.com/ko/',
      category: '개발',
      createdAt: link.createdAt
    })
    expect(await state().updateLink(link.id, { title: 'x', url: 'ftp://x.com' })).toBe(false)
    expect(await state().updateLink('missing', { title: 'x', url: 'x.com' })).toBe(false)
    await state().removeLink(link.id)
    expect(state().data.links).toEqual([])
  })
})
