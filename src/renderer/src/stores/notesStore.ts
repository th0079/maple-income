import { create } from 'zustand'
import { v4 as uuidv4 } from 'uuid'
import {
  createEmptyNotesData,
  normalizeNotesData,
  type BossClearTimeRecord,
  type BossPartyBoss,
  type BossPartyDay,
  type BossPartyMember,
  type BossPartyMemo,
  type Difficulty,
  type EquipItem,
  type EquipTitle,
  type EquipmentNoteSnapshot,
  type NoteLink,
  type NotesData,
  type SpecGoalItem,
  type SpecGoalPriority,
  type UserNote,
  type ZeroLook
} from '@shared/types'
import { storeApi } from '../services/bridge'
import { migrateNotesDataSeasonBoss } from '@shared/seasonBossMigration'
import { assertLoaded } from './storeGuards'
import { createLoadGuard, readWithoutLocalChanges } from './loadGuard'
import { cleanItemMemos } from '../utils/equipmentNotes'
import { normalizeDamageDealt } from '../utils/bossClearTime'
import {
  moveDashboardGoalOrder,
  nextDashboardGoalOrder,
  normalizeSpecGoalCost
} from '../utils/specGoals'
import {
  MAX_LINK_CATEGORY_LENGTH,
  MAX_LINK_MEMO_LENGTH,
  MAX_LINK_TITLE_LENGTH,
  displayLinkUrl,
  normalizeLinkUrl
} from '../utils/noteLinks'
import {
  attachMemberZeroLook,
  buildDefaultPartyTitle,
  cleanBossPartyBosses,
  cleanBossPartyMembers,
  cleanSavedPartyMembers,
  getPartyBosses,
  normalizePartyTime,
  removeSavedPartyMemberByName,
  upsertSavedPartyMember,
  partyDayFields
} from '../utils/bossParty'
import { revertListChange } from '../utils/undoMerge'

export interface AddBossClearTimeInput {
  characterId: string
  characterName: string
  worldName?: string
  bossKey: string
  bossName: string
  difficulty: Difficulty
  clearTimeSeconds: number
  damageDealt?: string
  partySize?: number
  partyId?: string
  partyTitle?: string
  clearedDate: string
  memo?: string
}

export interface AddEquipmentSnapshotInput {
  characterId: string
  characterName: string
  worldName?: string
  avatarUrl?: string | null
  name: string
  presetNo?: 1 | 2 | 3
  snapshotDate: string
  items: EquipItem[]
  title?: EquipTitle | null
  summaryMemo?: string
}

export interface RefreshEquipmentSnapshotInput {
  characterName?: string
  worldName?: string
  avatarUrl?: string | null
  presetNo?: 1 | 2 | 3
  snapshotDate: string
  items: EquipItem[]
  title?: EquipTitle | null
}

/** 링크 모음 입력 (주소는 normalizeLinkUrl로 https에 맞춘다 — 읽을 수 없으면 저장하지 않는다) */
export interface NoteLinkInput {
  title: string
  url: string
  category?: string
  memo?: string
}

/** 링크 입력 → 저장할 칸 (주소를 읽을 수 없으면 null). 이름이 비면 짧은 주소 */
function toNoteLinkFields(
  input: NoteLinkInput
): Pick<NoteLink, 'title' | 'url' | 'category' | 'memo'> | null {
  const url = normalizeLinkUrl(input.url)
  if (!url) return null
  const title = (input.title.trim() || displayLinkUrl(url)).slice(0, MAX_LINK_TITLE_LENGTH)
  const category = input.category?.trim().slice(0, MAX_LINK_CATEGORY_LENGTH)
  const memo = input.memo?.trim().slice(0, MAX_LINK_MEMO_LENGTH)
  return { title, url, ...(category ? { category } : {}), ...(memo ? { memo } : {}) }
}

export interface AddSpecGoalInput {
  characterId: string
  characterName: string
  worldName?: string
  title: string
  category?: string
  estimatedCost?: number
  priority: SpecGoalPriority
  memo?: string
}

export interface AddBossPartyInput {
  title: string
  characterId?: string
  characterName?: string
  worldName?: string
  bossKey: string
  bossName: string
  difficulty: Difficulty
  bosses?: BossPartyBoss[]
  /** 정기 요일 (여러 개, 비면 요일 미정) */
  daysOfWeek?: BossPartyDay[]
  time?: string
  lootRule?: string
  members: BossPartyMember[]
  memo?: string
}

/** before → after로 바뀐 노트 항목만 지금 자료에서 되돌린다 (같은 항목이 또 바뀌었으면 null) */
function revertNotesChange(
  before: NotesData,
  after: NotesData,
  current: NotesData
): NotesData | null {
  const revert = <T extends { id: string }>(pick: (data: NotesData) => T[]): T[] | null =>
    revertListChange(pick(before), pick(after), pick(current), (item) => item.id)
  const notes = revert((data) => data.notes)
  const bossClearTimes = revert((data) => data.bossClearTimes)
  const equipmentSnapshots = revert((data) => data.equipmentSnapshots)
  const specGoals = revert((data) => data.specGoals)
  const bossParties = revert((data) => data.bossParties)
  const links = revert((data) => data.links)
  const savedPartyMembers = revertListChange(
    before.savedPartyMembers,
    after.savedPartyMembers,
    current.savedPartyMembers,
    (member) => member.name.trim().toLowerCase()
  )
  if (
    !notes ||
    !bossClearTimes ||
    !equipmentSnapshots ||
    !specGoals ||
    !bossParties ||
    !links ||
    !savedPartyMembers
  ) {
    return null
  }
  return {
    ...current,
    notes,
    bossClearTimes,
    equipmentSnapshots,
    specGoals,
    bossParties,
    links,
    savedPartyMembers
  }
}

interface NotesState {
  data: NotesData
  loaded: boolean
  load: () => Promise<void>
  restoreNotesData: (before: NotesData, after: NotesData) => Promise<boolean>
  addNote: (input?: { title?: string; content?: string }) => Promise<UserNote>
  updateNote: (
    id: string,
    updates: Partial<Pick<UserNote, 'title' | 'content' | 'pinned'>>
  ) => Promise<void>
  togglePinNote: (id: string) => Promise<void>
  removeNote: (id: string) => Promise<void>
  addBossClearTime: (input: AddBossClearTimeInput) => Promise<BossClearTimeRecord>
  updateBossClearTime: (
    id: string,
    updates: Partial<Omit<BossClearTimeRecord, 'id' | 'createdAt' | 'updatedAt'>>
  ) => Promise<void>
  removeBossClearTime: (id: string) => Promise<void>
  addEquipmentSnapshot: (input: AddEquipmentSnapshotInput) => Promise<EquipmentNoteSnapshot>
  renameEquipmentSnapshot: (id: string, name: string) => Promise<void>
  updateEquipmentSnapshotSummary: (id: string, summaryMemo: string) => Promise<void>
  refreshEquipmentSnapshot: (id: string, payload: RefreshEquipmentSnapshotInput) => Promise<void>
  setEquipmentItemMemo: (snapshotId: string, slot: string, memo: string) => Promise<void>
  removeEquipmentSnapshot: (id: string) => Promise<void>
  addSpecGoal: (input: AddSpecGoalInput) => Promise<SpecGoalItem>
  updateSpecGoal: (
    id: string,
    updates: Partial<Omit<SpecGoalItem, 'id' | 'createdAt' | 'updatedAt'>>
  ) => Promise<void>
  toggleSpecGoalComplete: (id: string) => Promise<void>
  /** 대시보드 목표로 등록(맨 뒤 순서로) 또는 해제 */
  setSpecGoalDashboard: (id: string, registered: boolean) => Promise<void>
  /** 대시보드 목표 채우는 순서를 한 칸 앞(-1)·뒤(1)로 */
  moveSpecGoalDashboard: (id: string, direction: -1 | 1) => Promise<void>
  removeSpecGoal: (id: string) => Promise<void>
  addBossParty: (input: AddBossPartyInput) => Promise<BossPartyMemo>
  updateBossParty: (
    id: string,
    updates: Partial<Omit<BossPartyMemo, 'id' | 'createdAt' | 'updatedAt'>>
  ) => Promise<void>
  removeBossParty: (id: string) => Promise<void>
  savePartyMember: (member: BossPartyMember) => Promise<void>
  updateSavedPartyMembers: (members: BossPartyMember[]) => Promise<void>
  /** 뒤편에서 받은 제로 이미지를 그 캐릭터가 있는 파티·저장한 파티원에 모두 넣는다 */
  setPartyMemberZeroLook: (avatarUrl: string, zeroLook: ZeroLook) => Promise<void>
  removeSavedPartyMember: (name: string) => Promise<void>
  /** 주소를 읽을 수 없으면 저장하지 않고 null */
  addLink: (input: NoteLinkInput) => Promise<NoteLink | null>
  /** 주소를 읽을 수 없거나 없는 링크면 저장하지 않고 false */
  updateLink: (id: string, input: NoteLinkInput) => Promise<boolean>
  removeLink: (id: string) => Promise<void>
}

export const useNotesStore = create<NotesState>((set, get) => {
  async function persistMutation(buildNext: (current: NotesData) => NotesData): Promise<void> {
    assertLoaded(get().loaded)
    const next = buildNext(get().data)
    set({ data: next })
    await storeApi.setNotesData(next)
  }

  return {
    data: createEmptyNotesData(),
    loaded: false,

    load: async () => {
      const loaded = await readWithoutLocalChanges(
        notesLoadGuard,
        () => get().loaded,
        () => storeApi.getNotesData()
      )
      if (!loaded) return
      notesLoadGuard.apply(() =>
        set({ data: migrateNotesDataSeasonBoss(normalizeNotesData(loaded)), loaded: true })
      )
    },

    restoreNotesData: async (before, after) => {
      assertLoaded(get().loaded)
      const data = revertNotesChange(before, after, get().data)
      if (!data) return false
      set({ data })
      await storeApi.setNotesData(data)
      return true
    },

    addNote: async (input) => {
      const now = new Date().toISOString()
      const note: UserNote = {
        id: uuidv4(),
        title: input?.title?.trim() || '새 노트',
        content: input?.content ?? '',
        pinned: false,
        createdAt: now,
        updatedAt: now
      }
      await persistMutation((current) => ({
        ...current,
        notes: [note, ...current.notes]
      }))
      return note
    },

    updateNote: async (id, updates) => {
      const target = get().data.notes.find((item) => item.id === id)
      if (!target) return
      const nextTitle = updates.title !== undefined ? updates.title : target.title
      const nextContent = updates.content !== undefined ? updates.content : target.content
      const nextPinned = updates.pinned !== undefined ? updates.pinned : target.pinned
      if (
        nextTitle === target.title &&
        nextContent === target.content &&
        nextPinned === target.pinned
      ) {
        return
      }
      const now = new Date().toISOString()
      await persistMutation((current) => ({
        ...current,
        notes: current.notes.map((item) =>
          item.id === id
            ? {
                ...item,
                title: nextTitle,
                content: nextContent,
                pinned: nextPinned,
                updatedAt: now
              }
            : item
        )
      }))
    },

    togglePinNote: async (id) => {
      const target = get().data.notes.find((item) => item.id === id)
      if (!target) return
      const now = new Date().toISOString()
      await persistMutation((current) => ({
        ...current,
        notes: current.notes.map((item) =>
          item.id === id ? { ...item, pinned: !item.pinned, updatedAt: now } : item
        )
      }))
    },

    removeNote: async (id) => {
      await persistMutation((current) => ({
        ...current,
        notes: current.notes.filter((item) => item.id !== id)
      }))
    },

    addBossClearTime: async (input) => {
      const now = new Date().toISOString()
      const trimmedMemo = input.memo?.trim()
      const normalizedDamage = normalizeDamageDealt(input.damageDealt)
      const record: BossClearTimeRecord = {
        id: uuidv4(),
        characterId: input.characterId,
        characterName: input.characterName,
        ...(input.worldName ? { worldName: input.worldName } : {}),
        bossKey: input.bossKey,
        bossName: input.bossName,
        difficulty: input.difficulty,
        clearTimeSeconds: input.clearTimeSeconds,
        ...(normalizedDamage ? { damageDealt: normalizedDamage } : {}),
        ...(input.partySize !== undefined ? { partySize: input.partySize } : {}),
        ...(input.partyId ? { partyId: input.partyId } : {}),
        ...(input.partyId && input.partyTitle?.trim()
          ? { partyTitle: input.partyTitle.trim() }
          : {}),
        clearedDate: input.clearedDate,
        ...(trimmedMemo ? { memo: trimmedMemo } : {}),
        createdAt: now,
        updatedAt: now
      }
      await persistMutation((current) => ({
        ...current,
        bossClearTimes: [record, ...current.bossClearTimes]
      }))
      return record
    },

    updateBossClearTime: async (id, updates) => {
      const target = get().data.bossClearTimes.find((item) => item.id === id)
      if (!target) return
      const now = new Date().toISOString()
      await persistMutation((current) => ({
        ...current,
        bossClearTimes: current.bossClearTimes.map((item) => {
          if (item.id !== id) return item
          const nextMemo = updates.memo !== undefined ? updates.memo.trim() : item.memo
          const next: BossClearTimeRecord = {
            ...item,
            ...updates,
            updatedAt: now
          }
          if (nextMemo) next.memo = nextMemo
          else delete next.memo
          if ('damageDealt' in updates) {
            const nextDamage = normalizeDamageDealt(updates.damageDealt)
            if (nextDamage) next.damageDealt = nextDamage
            else delete next.damageDealt
          }
          if (!next.worldName) delete next.worldName
          // 파티 연결을 끊으면(빈 id) 파티 이름도 지운다
          if (!next.partyId) {
            delete next.partyId
            delete next.partyTitle
          } else if (next.partyTitle !== undefined) {
            const title = next.partyTitle.trim()
            if (title) next.partyTitle = title
            else delete next.partyTitle
          }
          return next
        })
      }))
    },

    removeBossClearTime: async (id) => {
      await persistMutation((current) => ({
        ...current,
        bossClearTimes: current.bossClearTimes.filter((item) => item.id !== id)
      }))
    },

    addEquipmentSnapshot: async (input) => {
      const now = new Date().toISOString()
      const trimmedSummary = input.summaryMemo?.trim()
      const snapshot: EquipmentNoteSnapshot = {
        id: uuidv4(),
        characterId: input.characterId,
        characterName: input.characterName,
        ...(input.worldName ? { worldName: input.worldName } : {}),
        ...(input.avatarUrl !== undefined ? { avatarUrl: input.avatarUrl } : {}),
        name: input.name.trim() || `${input.snapshotDate} 세팅`,
        ...(input.presetNo !== undefined ? { presetNo: input.presetNo } : {}),
        snapshotDate: input.snapshotDate,
        items: input.items,
        ...(input.title ? { title: input.title } : {}),
        itemMemos: {},
        ...(trimmedSummary ? { summaryMemo: trimmedSummary } : {}),
        createdAt: now,
        updatedAt: now,
        refreshedAt: now
      }
      await persistMutation((current) => ({
        ...current,
        equipmentSnapshots: [snapshot, ...current.equipmentSnapshots]
      }))
      return snapshot
    },

    renameEquipmentSnapshot: async (id, name) => {
      const trimmed = name.trim()
      if (!trimmed) return
      const now = new Date().toISOString()
      await persistMutation((current) => ({
        ...current,
        equipmentSnapshots: current.equipmentSnapshots.map((snapshot) =>
          snapshot.id === id ? { ...snapshot, name: trimmed, updatedAt: now } : snapshot
        )
      }))
    },

    updateEquipmentSnapshotSummary: async (id, summaryMemo) => {
      const trimmed = summaryMemo.trim()
      const now = new Date().toISOString()
      await persistMutation((current) => ({
        ...current,
        equipmentSnapshots: current.equipmentSnapshots.map((snapshot) => {
          if (snapshot.id !== id) return snapshot
          const next: EquipmentNoteSnapshot = { ...snapshot, updatedAt: now }
          if (trimmed) next.summaryMemo = trimmed
          else delete next.summaryMemo
          return next
        })
      }))
    },

    refreshEquipmentSnapshot: async (id, payload) => {
      const now = new Date().toISOString()
      await persistMutation((current) => ({
        ...current,
        equipmentSnapshots: current.equipmentSnapshots.map((snapshot) => {
          if (snapshot.id !== id) return snapshot
          const next: EquipmentNoteSnapshot = {
            ...snapshot,
            characterName: payload.characterName ?? snapshot.characterName,
            ...(payload.worldName !== undefined
              ? payload.worldName
                ? { worldName: payload.worldName }
                : {}
              : snapshot.worldName
                ? { worldName: snapshot.worldName }
                : {}),
            ...(payload.avatarUrl !== undefined
              ? { avatarUrl: payload.avatarUrl }
              : snapshot.avatarUrl !== undefined
                ? { avatarUrl: snapshot.avatarUrl }
                : {}),
            ...(payload.presetNo !== undefined
              ? { presetNo: payload.presetNo }
              : snapshot.presetNo !== undefined
                ? { presetNo: snapshot.presetNo }
                : {}),
            snapshotDate: payload.snapshotDate,
            items: payload.items,
            title: payload.title ?? null,
            // 갱신 시 기존 슬롯별 메모와 전체 메모는 그대로 보존한다
            itemMemos: snapshot.itemMemos,
            updatedAt: now,
            refreshedAt: now
          }
          if (!payload.worldName && payload.worldName !== undefined) {
            delete next.worldName
          }
          return next
        })
      }))
    },

    setEquipmentItemMemo: async (snapshotId, slot, memo) => {
      const now = new Date().toISOString()
      await persistMutation((current) => ({
        ...current,
        equipmentSnapshots: current.equipmentSnapshots.map((snapshot) => {
          if (snapshot.id !== snapshotId) return snapshot
          const nextMemos = cleanItemMemos({ ...snapshot.itemMemos, [slot]: memo })
          return {
            ...snapshot,
            itemMemos: nextMemos,
            updatedAt: now
          }
        })
      }))
    },

    removeEquipmentSnapshot: async (id) => {
      await persistMutation((current) => ({
        ...current,
        equipmentSnapshots: current.equipmentSnapshots.filter((snapshot) => snapshot.id !== id)
      }))
    },

    addSpecGoal: async (input) => {
      const now = new Date().toISOString()
      const trimmedTitle = input.title.trim() || '새 목표'
      const trimmedCategory = input.category?.trim()
      const trimmedMemo = input.memo?.trim()
      const cost = normalizeSpecGoalCost(input.estimatedCost)
      const item: SpecGoalItem = {
        id: uuidv4(),
        characterId: input.characterId,
        characterName: input.characterName,
        ...(input.worldName ? { worldName: input.worldName } : {}),
        title: trimmedTitle,
        ...(trimmedCategory ? { category: trimmedCategory } : {}),
        ...(cost !== undefined ? { estimatedCost: cost } : {}),
        priority: input.priority,
        completed: false,
        ...(trimmedMemo ? { memo: trimmedMemo } : {}),
        createdAt: now,
        updatedAt: now
      }
      await persistMutation((current) => ({
        ...current,
        specGoals: [item, ...current.specGoals]
      }))
      return item
    },

    updateSpecGoal: async (id, updates) => {
      const target = get().data.specGoals.find((item) => item.id === id)
      if (!target) return
      const now = new Date().toISOString()
      await persistMutation((current) => ({
        ...current,
        specGoals: current.specGoals.map((item) => {
          if (item.id !== id) return item
          const next: SpecGoalItem = {
            ...item,
            ...updates,
            updatedAt: now
          }
          if (updates.title !== undefined) {
            next.title = updates.title.trim() || item.title
          }
          if ('category' in updates) {
            const cat = updates.category?.trim()
            if (cat) next.category = cat
            else delete next.category
          }
          if ('memo' in updates) {
            const memoText = updates.memo?.trim()
            if (memoText) next.memo = memoText
            else delete next.memo
          }
          if ('estimatedCost' in updates) {
            const cost = normalizeSpecGoalCost(updates.estimatedCost)
            if (cost !== undefined) next.estimatedCost = cost
            else delete next.estimatedCost
          }
          if ('completed' in updates) {
            if (updates.completed) {
              next.completed = true
              next.completedAt = updates.completedAt ?? now
            } else {
              next.completed = false
              delete next.completedAt
            }
          }
          if (!next.worldName) delete next.worldName
          return next
        })
      }))
    },

    toggleSpecGoalComplete: async (id) => {
      const target = get().data.specGoals.find((item) => item.id === id)
      if (!target) return
      const now = new Date().toISOString()
      await persistMutation((current) => ({
        ...current,
        specGoals: current.specGoals.map((item) => {
          if (item.id !== id) return item
          if (item.completed) {
            const next: SpecGoalItem = { ...item, completed: false, updatedAt: now }
            delete next.completedAt
            return next
          }
          return { ...item, completed: true, completedAt: now, updatedAt: now }
        })
      }))
    },

    setSpecGoalDashboard: async (id, registered) => {
      const target = get().data.specGoals.find((item) => item.id === id)
      if (!target || !!target.dashboardGoalAt === registered) return
      const now = new Date().toISOString()
      await persistMutation((current) => {
        // 새로 등록하면 지금 등록한 목표들 맨 뒤 순서로 채운다
        const order = nextDashboardGoalOrder(current.specGoals)
        return {
          ...current,
          specGoals: current.specGoals.map((item) => {
            if (item.id !== id) return item
            const next: SpecGoalItem = { ...item, updatedAt: now }
            if (registered) {
              next.dashboardGoalAt = now
              next.dashboardGoalOrder = order
            } else {
              delete next.dashboardGoalAt
              delete next.dashboardGoalOrder
            }
            return next
          })
        }
      })
    },

    moveSpecGoalDashboard: async (id, direction) => {
      const orders = moveDashboardGoalOrder(get().data.specGoals, id, direction)
      if (!orders) return
      await persistMutation((current) => {
        // 저장 직전 목록으로 다시 계산한다 (그사이 바뀌었으면 그 기준으로)
        const latest = moveDashboardGoalOrder(current.specGoals, id, direction)
        if (!latest) return current
        return {
          ...current,
          specGoals: current.specGoals.map((item) =>
            latest.has(item.id) ? { ...item, dashboardGoalOrder: latest.get(item.id) } : item
          )
        }
      })
    },

    addLink: async (input) => {
      const fields = toNoteLinkFields(input)
      if (!fields) return null
      const now = new Date().toISOString()
      const link: NoteLink = { id: uuidv4(), ...fields, createdAt: now, updatedAt: now }
      await persistMutation((current) => ({ ...current, links: [link, ...current.links] }))
      return link
    },

    updateLink: async (id, input) => {
      const fields = toNoteLinkFields(input)
      if (!fields || !get().data.links.some((link) => link.id === id)) return false
      const now = new Date().toISOString()
      await persistMutation((current) => ({
        ...current,
        links: current.links.map((link) =>
          link.id === id
            ? { id: link.id, ...fields, createdAt: link.createdAt, updatedAt: now }
            : link
        )
      }))
      return true
    },

    removeLink: async (id) => {
      await persistMutation((current) => ({
        ...current,
        links: current.links.filter((link) => link.id !== id)
      }))
    },

    removeSpecGoal: async (id) => {
      await persistMutation((current) => ({
        ...current,
        specGoals: current.specGoals.filter((item) => item.id !== id)
      }))
    },

    addBossParty: async (input) => {
      const now = new Date().toISOString()
      const validTime = normalizePartyTime(input.time)
      const trimmedRule = input.lootRule?.trim()
      const trimmedMemo = input.memo?.trim()
      const members = cleanBossPartyMembers(input.members)
      const normalizedBosses = cleanBossPartyBosses(
        input.bosses && input.bosses.length > 0
          ? input.bosses
          : [{ bossKey: input.bossKey, bossName: input.bossName, difficulty: input.difficulty }]
      )
      const primary = normalizedBosses[0] ?? {
        bossKey: input.bossKey,
        bossName: input.bossName,
        difficulty: input.difficulty
      }
      const party: BossPartyMemo = {
        id: uuidv4(),
        title: input.title.trim() || buildDefaultPartyTitle(normalizedBosses),
        ...(input.characterId ? { characterId: input.characterId } : {}),
        ...(input.characterId && input.characterName ? { characterName: input.characterName } : {}),
        ...(input.characterId && input.worldName ? { worldName: input.worldName } : {}),
        bossKey: primary.bossKey,
        bossName: primary.bossName,
        difficulty: primary.difficulty,
        bosses: normalizedBosses,
        ...partyDayFields(input.daysOfWeek),
        ...(validTime ? { time: validTime } : {}),
        ...(trimmedRule ? { lootRule: trimmedRule } : {}),
        members,
        ...(trimmedMemo ? { memo: trimmedMemo } : {}),
        createdAt: now,
        updatedAt: now
      }
      await persistMutation((current) => ({
        ...current,
        bossParties: [party, ...current.bossParties]
      }))
      return party
    },

    updateBossParty: async (id, updates) => {
      const target = get().data.bossParties.find((item) => item.id === id)
      if (!target) return
      const now = new Date().toISOString()
      await persistMutation((current) => ({
        ...current,
        bossParties: current.bossParties.map((item) => {
          if (item.id !== id) return item
          const next: BossPartyMemo = {
            ...item,
            ...updates,
            updatedAt: now
          }
          if (updates.bosses !== undefined) {
            const cleanedBosses = cleanBossPartyBosses(updates.bosses)
            if (cleanedBosses.length > 0) {
              next.bosses = cleanedBosses
              next.bossKey = cleanedBosses[0].bossKey
              next.bossName = cleanedBosses[0].bossName
              next.difficulty = cleanedBosses[0].difficulty
            }
          } else if (
            updates.bossKey !== undefined ||
            updates.bossName !== undefined ||
            updates.difficulty !== undefined
          ) {
            next.bosses = [
              {
                bossKey: next.bossKey,
                bossName: next.bossName,
                difficulty: next.difficulty
              }
            ]
          }
          if (updates.title !== undefined) {
            next.title = updates.title.trim() || buildDefaultPartyTitle(getPartyBosses(next))
          }
          if ('characterId' in updates && !updates.characterId) {
            delete next.characterId
            delete next.characterName
            delete next.worldName
          }
          if (!next.worldName) delete next.worldName
          if ('daysOfWeek' in updates) {
            delete next.dayOfWeek
            delete next.daysOfWeek
            Object.assign(next, partyDayFields(updates.daysOfWeek))
          }
          if ('time' in updates) {
            const validTime = normalizePartyTime(updates.time)
            if (validTime) next.time = validTime
            else delete next.time
          }
          if ('lootRule' in updates) {
            const rule = updates.lootRule?.trim()
            if (rule) next.lootRule = rule
            else delete next.lootRule
          }
          if ('memo' in updates) {
            const memoText = updates.memo?.trim()
            if (memoText) next.memo = memoText
            else delete next.memo
          }
          if (updates.members !== undefined) {
            next.members = cleanBossPartyMembers(updates.members)
          }
          return next
        })
      }))
    },

    removeBossParty: async (id) => {
      await persistMutation((current) => ({
        ...current,
        bossParties: current.bossParties.filter((item) => item.id !== id)
      }))
    },

    savePartyMember: async (member) => {
      const [cleaned] = cleanSavedPartyMembers([member])
      if (!cleaned) return
      const currentList = get().data.savedPartyMembers
      const nextList = upsertSavedPartyMember(currentList, cleaned)
      const existing = currentList.find(
        (item) => item.name.trim().toLowerCase() === cleaned.name.toLowerCase()
      )
      if (
        existing &&
        existing.name === cleaned.name &&
        existing.className === cleaned.className &&
        existing.level === cleaned.level &&
        existing.worldName === cleaned.worldName &&
        existing.guildName === cleaned.guildName &&
        existing.avatarUrl === cleaned.avatarUrl &&
        JSON.stringify(existing.zeroLook) === JSON.stringify(cleaned.zeroLook) &&
        existing.refreshedAt === cleaned.refreshedAt
      ) {
        return
      }
      await persistMutation((current) => ({
        ...current,
        savedPartyMembers:
          current.savedPartyMembers === currentList
            ? nextList
            : upsertSavedPartyMember(current.savedPartyMembers, cleaned)
      }))
    },

    updateSavedPartyMembers: async (members) => {
      const cleaned = cleanSavedPartyMembers(members)
      await persistMutation((current) => ({
        ...current,
        savedPartyMembers: cleaned
      }))
    },

    setPartyMemberZeroLook: async (avatarUrl, zeroLook) => {
      const { savedPartyMembers, bossParties } = get().data
      const uses = (members: BossPartyMember[]): boolean =>
        members.some((member) => member.avatarUrl === avatarUrl)
      if (!uses(savedPartyMembers) && !bossParties.some((party) => uses(party.members))) return
      await persistMutation((current) => ({
        ...current,
        savedPartyMembers: attachMemberZeroLook(current.savedPartyMembers, avatarUrl, zeroLook),
        bossParties: current.bossParties.map((party) =>
          uses(party.members)
            ? { ...party, members: attachMemberZeroLook(party.members, avatarUrl, zeroLook) }
            : party
        )
      }))
    },

    removeSavedPartyMember: async (name) => {
      const nextPreview = removeSavedPartyMemberByName(get().data.savedPartyMembers, name)
      if (nextPreview.length === get().data.savedPartyMembers.length) return
      await persistMutation((current) => ({
        ...current,
        savedPartyMembers: removeSavedPartyMemberByName(current.savedPartyMembers, name)
      }))
    }
  }
})

const notesLoadGuard = createLoadGuard(useNotesStore)
