import { create } from 'zustand'
import type { Character, SchedulerCharacterStateResponse } from '@shared/types'
import { nexonApi } from '../services/bridge'
import {
  EXTREME_MONSTER_PARK_QUEST,
  bestHomeworkStatus,
  mergeSavedHomework,
  missingHomeworkCycles,
  parseSchedulerHomework,
  homeworkAfterResets,
  previousKstDates,
  withRememberedShared,
  withSavedHomework,
  unknownHomeworkTypes,
  weekLookbackDates,
  weekStartKst,
  type CharacterHomework,
  type HomeworkCycle,
  type HomeworkStatus,
  type SavedHomework,
  type SharedRegistrations
} from '../utils/homework'
import { toKstDateStr } from '../utils/resetTracker'
import { userErrorMessage } from '../utils/ipcErrorMessage'

/**
 * 숙제 페이지 데이터 (스케줄러 API의 일일·주간 콘텐츠). 저장하지 않고 메모리에만 둔다 —
 * 페이지를 열 때 오래됐으면(STALE_MS) 다시 받고, 새로고침 단추로 바로 다시 받는다.
 * 캐릭터 식별자(ocid)는 들고 있지 않고 캐릭터 id로만 묶는다.
 */

/** 이보다 오래된 기록은 페이지를 열 때 다시 받는다 */
export const HOMEWORK_STALE_MS = 5 * 60 * 1000
/** 한 번에 부르는 캐릭터 수 (호출 허용량을 넘지 않게) */
const MAX_CONCURRENT = 3

export type HomeworkEntry =
  | ({
      state: 'ok'
      fetchedAt: number
      /** 이번 조회가 실패해 마지막으로 받은 목록을 보여 줄 때: 그 목록을 받은 시각과 실패 사유 */
      cached?: { savedAt: number; reason: string }
    } & CharacterHomework)
  /** 응답은 왔지만 일일·주간 콘텐츠가 비어 있음 (그날 접속하지 않음 등) */
  | { state: 'empty'; fetchedAt: number }
  /** 데이터 없음 (API 키와 다른 넥슨 계정의 캐릭터이거나 그날 기록이 없음) */
  | { state: 'unavailable'; fetchedAt: number }
  | { state: 'error'; fetchedAt: number; message: string }
  /** 식별자가 없어 부를 수 없음 */
  | { state: 'no-ocid'; fetchedAt: number }

interface HomeworkState {
  entries: Record<string, HomeworkEntry>
  loadingIds: string[]
  /** 월드 → 이번 주 익스트림 몬스터파크 상태 */
  extremeWeek: Record<string, ExtremeWeekRecord>
  /** 캐릭터 id → 지난 날짜에서 등록 목록을 찾아본 날 (KST) — 캐릭터당 하루 한 번만 찾는다 */
  recoveryTriedOn: Record<string, string>
  /** 캐릭터들의 숙제를 받는다. force가 아니면 오래되지 않은 기록은 건너뛴다 */
  loadAll: (characters: readonly Character[], options?: { force?: boolean }) => Promise<void>
}

/**
 * 캐릭터별 마지막 캐릭터 숙제 등록 목록 (이 기기 localStorage). 캐릭터가 접속하면 바로 다시 생기는
 * 보조 기록이라 계정 데이터에 저장하지 않는다. 읽기·쓰기에 실패해도 화면은 응답 그대로 그린다
 */
const SAVED_HOMEWORK_KEY = 'msi.homeworkRegistrations'

function readAllSavedHomework(): Record<string, SavedHomework> {
  try {
    const raw = localStorage.getItem(SAVED_HOMEWORK_KEY)
    const parsed: unknown = raw ? JSON.parse(raw) : null
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, SavedHomework>) : {}
  } catch {
    return {}
  }
}

function readSavedHomework(characterId: string): SavedHomework | null {
  const saved = readAllSavedHomework()[characterId]
  return saved && Array.isArray(saved.daily) && Array.isArray(saved.weekly) ? saved : null
}

function writeSavedHomework(characterId: string, saved: SavedHomework): void {
  try {
    const all = readAllSavedHomework()
    if (JSON.stringify(all[characterId]) === JSON.stringify(saved)) return
    localStorage.setItem(SAVED_HOMEWORK_KEY, JSON.stringify({ ...all, [characterId]: saved }))
  } catch {
    // 저장하지 못해도 이번 화면에는 영향이 없다
  }
}

/**
 * 공유 숙제(넥슨 ID·월드 공통) 등록 기억 (이 기기 localStorage, `withRememberedShared`).
 * 다른 캐릭터로 접속하면 앞 캐릭터가 등록한 공유 컨텐츠의 등록이 꺼져 와서 한 번 본 등록을 남겨 둔다
 */
const SHARED_REGISTRATIONS_KEY = 'msi.homeworkSharedRegistrations'

function readSharedRegistrations(): SharedRegistrations {
  try {
    const raw = localStorage.getItem(SHARED_REGISTRATIONS_KEY)
    const parsed: unknown = raw ? JSON.parse(raw) : null
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {}
    return Object.fromEntries(
      Object.entries(parsed as Record<string, unknown>)
        .filter((entry): entry is [string, unknown[]] => Array.isArray(entry[1]))
        .map(([scope, keys]) => [scope, keys.filter((key) => typeof key === 'string')])
    )
  } catch {
    return {}
  }
}

/** 공유 숙제 등록을 기억에 더하고, 꺼져 온 등록은 기억대로 켠다 */
function withRememberedSharedEntry(entry: HomeworkEntry, world: string): HomeworkEntry {
  if (entry.state !== 'ok') return entry
  const before = readSharedRegistrations()
  const { homework, remembered } = withRememberedShared(entry, world, before)
  try {
    if (JSON.stringify(remembered) !== JSON.stringify(before)) {
      localStorage.setItem(SHARED_REGISTRATIONS_KEY, JSON.stringify(remembered))
    }
  } catch {
    // 저장하지 못해도 이번 화면에는 영향이 없다
  }
  return { ...entry, ...homework }
}

/**
 * 캐릭터별 마지막으로 받은 숙제 목록 (이 기기 localStorage) — 조회가 실패하면(API 점검 등) 대신 보여 준다.
 * 넥슨 이용 의무(받아 쌓은 데이터는 30일 안에 갱신)에 맞춰 30일이 지난 목록은 쓰지 않는다
 */
const LAST_HOMEWORK_KEY = 'msi.homeworkLastSuccess'
const LAST_HOMEWORK_MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000

interface LastHomework extends CharacterHomework {
  savedAt: number
}

function readAllLastHomework(): Record<string, LastHomework> {
  try {
    const raw = localStorage.getItem(LAST_HOMEWORK_KEY)
    const parsed: unknown = raw ? JSON.parse(raw) : null
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? (parsed as Record<string, LastHomework>)
      : {}
  } catch {
    return {}
  }
}

function writeLastHomework(characterId: string, homework: CharacterHomework, now: number): void {
  try {
    const all = readAllLastHomework()
    // 30일이 지난 목록은 이참에 지운다
    const kept = Object.fromEntries(
      Object.entries(all).filter(([, entry]) => now - entry.savedAt <= LAST_HOMEWORK_MAX_AGE_MS)
    )
    kept[characterId] = { savedAt: now, daily: homework.daily, weekly: homework.weekly }
    localStorage.setItem(LAST_HOMEWORK_KEY, JSON.stringify(kept))
  } catch {
    // 저장하지 못해도 이번 화면에는 영향이 없다
  }
}

/** 마지막으로 받은 목록을 지금 기준(지난 초기화는 처음 상태)으로. 없거나 30일이 지났으면 null */
export function lastHomeworkFor(
  saved: LastHomework | undefined,
  now: number
): (CharacterHomework & { savedAt: number }) | null {
  if (
    !saved ||
    typeof saved.savedAt !== 'number' ||
    !Array.isArray(saved.daily) ||
    !Array.isArray(saved.weekly) ||
    now - saved.savedAt > LAST_HOMEWORK_MAX_AGE_MS
  ) {
    return null
  }
  const homework = homeworkAfterResets(
    saved,
    toKstDateStr(new Date(saved.savedAt)),
    toKstDateStr(new Date(now))
  )
  return { ...homework, savedAt: saved.savedAt }
}

/** 기억한 등록 목록이 없을 때 지난 날짜(어제부터 이 일수 전까지)에서 찾는다 */
const RECOVER_DAYS = 7

/**
 * 캐릭터 숙제가 빠진 주기인데 기억한 그 주기의 목록이 비어 있으면, 지난 날짜 응답에서 그 주기의 등록 목록을 한 번 찾아
 * 기억한다. 어제 데이터는 자정 뒤 몇 시간 동안 준비 중(null)이라 그 전날로 넘어간다
 */
async function recoverSavedHomework(
  character: Character,
  cycles: readonly HomeworkCycle[],
  current: SavedHomework | null
): Promise<SavedHomework | null> {
  if (!character.ocid) return current
  let saved: SavedHomework = current ?? { daily: [], weekly: [] }
  for (const date of previousKstDates(toKstDateStr(), RECOVER_DAYS)) {
    let response: SchedulerCharacterStateResponse | null
    try {
      response = (await nexonApi.getSchedulerCharacterState(
        character.ocid,
        date
      )) as SchedulerCharacterStateResponse | null
    } catch (error) {
      console.error('[homeworkStore] 지난 날짜 등록 목록 조회 오류:', error)
      break
    }
    if (!response) continue
    const past = parseSchedulerHomework(response)
    const found = cycles.filter((cycle) => !missingHomeworkCycles(past).includes(cycle))
    if (found.length === 0) continue
    // 캐릭터 숙제가 있는 가장 최근 날짜에서 찾은 주기만 채우고 멈춘다 (지난 날짜 조회를 늘리지 않게)
    const fresh = mergeSavedHomework(saved, past)
    saved = { ...saved, ...Object.fromEntries(found.map((cycle) => [cycle, fresh[cycle]])) }
    writeSavedHomework(character.id, saved)
    break
  }
  return saved
}

async function fetchEntry(
  character: Character,
  /** 지난 날짜에서 등록 목록을 찾아봐도 되는지 (오늘 이미 찾아봤으면 false) */
  canRecover: () => boolean
): Promise<HomeworkEntry> {
  const fetchedAt = Date.now()
  if (!character.ocid) return { state: 'no-ocid', fetchedAt }
  try {
    const response = (await nexonApi.getSchedulerCharacterState(
      character.ocid
    )) as SchedulerCharacterStateResponse | null
    if (!response) return { state: 'unavailable', fetchedAt }
    const unknownTypes = unknownHomeworkTypes(response)
    if (unknownTypes.length > 0) {
      console.warn('[homeworkStore] 알 수 없는 스케줄러 콘텐츠 type:', unknownTypes)
    }
    const parsed = parseSchedulerHomework(response)
    // 캐릭터 숙제가 온 주기는 등록 목록을 기억하고, 빠진 주기(일간·주간 초기화 뒤 아직 접속 전)는 기억한 목록으로 채운다
    const missing = missingHomeworkCycles(parsed)
    let saved = readSavedHomework(character.id)
    if (missing.length < 2) {
      saved = mergeSavedHomework(saved, parsed)
      writeSavedHomework(character.id, saved)
    }
    const unknown = missing.filter((cycle) => !saved || saved[cycle].length === 0)
    if (unknown.length > 0 && canRecover()) {
      saved = await recoverSavedHomework(character, unknown, saved)
    }
    const homework = withSavedHomework(parsed, saved)
    if (homework.daily.length === 0 && homework.weekly.length === 0) {
      return { state: 'empty', fetchedAt }
    }
    writeLastHomework(character.id, homework, fetchedAt)
    return { state: 'ok', fetchedAt, ...homework }
  } catch (error) {
    console.error('[homeworkStore] 스케줄러 조회 오류:', error)
    const message = userErrorMessage(error, '스케줄러를 불러오지 못했습니다.')
    // 마지막으로 받은 목록이 있으면 그걸 보여 준다 (지난 초기화는 처음 상태로)
    const last = lastHomeworkFor(readAllLastHomework()[character.id], fetchedAt)
    if (last) {
      return {
        state: 'ok',
        fetchedAt,
        daily: last.daily,
        weekly: last.weekly,
        cached: { savedAt: last.savedAt, reason: message }
      }
    }
    return { state: 'error', fetchedAt, message }
  }
}

/** 월드별 이번 주 익스트림 몬스터파크 보상 퀘스트의 가장 앞선 상태 */
export interface ExtremeWeekRecord {
  /** 이번 주 목요일 (KST) */
  week: string
  status: HomeworkStatus
  /** 지난 날짜를 마지막으로 본 날 (KST) — 지난 날짜 값은 바뀌지 않아 하루 한 번만 본다 */
  checkedOn: string
}

/** 익스트림 몬스터파크 퀘스트 상태를 status보다 뒤처지지 않게 올린다 */
function withExtremeStatus(entry: HomeworkEntry, status: HomeworkStatus): HomeworkEntry {
  if (entry.state !== 'ok') return entry
  const quest = entry.weekly.find((item) => item.name === EXTREME_MONSTER_PARK_QUEST)
  if (!quest || bestHomeworkStatus(quest.status, status) === quest.status) return entry
  return {
    ...entry,
    weekly: entry.weekly.map((item) => (item === quest ? { ...item, status } : item))
  }
}

/**
 * 익스트림 몬스터파크 보상 퀘스트는 완료(2)였다가 같은 주 안에 0으로 돌아가 오기도 한다(2026-10-28).
 * 월드마다 한 캐릭터로 이번 주 지난 날짜 응답을 최근 순으로 보고(완료를 찾으면 멈춤) 가장 앞선 상태를 기록한다.
 * 기록은 다음 새로고침에서 응답을 받는 즉시 적용해 체크가 사라졌다 다시 생기지 않게 한다
 */
async function backfillExtremeMonsterPark(
  characters: readonly Character[],
  entries: Readonly<Record<string, HomeworkEntry>>,
  records: Readonly<Record<string, ExtremeWeekRecord>>
): Promise<{ updates: Record<string, HomeworkEntry>; records: Record<string, ExtremeWeekRecord> }> {
  const today = toKstDateStr()
  const week = weekStartKst(today)
  const updates: Record<string, HomeworkEntry> = {}
  const nextRecords: Record<string, ExtremeWeekRecord> = {}
  const checkedWorlds = new Set<string>()
  for (const character of characters) {
    const entry = entries[character.id]
    const world = character.worldName ?? ''
    if (!character.ocid || entry?.state !== 'ok' || checkedWorlds.has(world)) continue
    const quest = entry.weekly.find((item) => item.name === EXTREME_MONSTER_PARK_QUEST)
    if (!quest) continue
    checkedWorlds.add(world)
    const record = records[world]?.week === week ? records[world] : undefined
    let best = bestHomeworkStatus(quest.status, record?.status ?? 'todo')
    // 이미 완료면 지난 날짜를 보지 않는다
    if (best !== 'done' && record?.checkedOn !== today) {
      for (const date of weekLookbackDates(today)) {
        let response: SchedulerCharacterStateResponse | null = null
        try {
          response = (await nexonApi.getSchedulerCharacterState(
            character.ocid,
            date
          )) as SchedulerCharacterStateResponse | null
        } catch (error) {
          console.error('[homeworkStore] 지난 날짜 스케줄러 조회 오류:', error)
          break
        }
        const past = response
          ? parseSchedulerHomework(response).weekly.find(
              (item) => item.name === EXTREME_MONSTER_PARK_QUEST
            )
          : undefined
        if (past) best = bestHomeworkStatus(best, past.status)
        if (best === 'done') break
      }
    }
    nextRecords[world] = { week, status: best, checkedOn: today }
    if (best !== quest.status) updates[character.id] = withExtremeStatus(entry, best)
  }
  return { updates, records: nextRecords }
}

export const useHomeworkStore = create<HomeworkState>((set, get) => ({
  entries: {},
  loadingIds: [],
  extremeWeek: {},
  recoveryTriedOn: {},

  loadAll: async (characters, options = {}) => {
    const now = Date.now()
    const { entries, loadingIds } = get()
    const targets = characters.filter((character) => {
      if (loadingIds.includes(character.id)) return false
      const entry = entries[character.id]
      return options.force || !entry || now - entry.fetchedAt >= HOMEWORK_STALE_MS
    })
    if (targets.length === 0) return

    const targetIds = targets.map((character) => character.id)
    set((state) => ({ loadingIds: [...state.loadingIds, ...targetIds] }))
    const week = weekStartKst(toKstDateStr())
    const queue = [...targets]
    const worker = async (): Promise<void> => {
      for (let character = queue.shift(); character; character = queue.shift()) {
        const fetched = await fetchEntry(character, () => {
          const today = toKstDateStr()
          if (get().recoveryTriedOn[character.id] === today) return false
          set((state) => ({
            recoveryTriedOn: { ...state.recoveryTriedOn, [character.id]: today }
          }))
          return true
        })
        const id = character.id
        // 이번 주에 이미 찾은 익스트림 몬스터파크 상태는 받자마자 적용하고, 공유 숙제는 기억한 등록을 더한다
        const world = character.worldName ?? ''
        const record = get().extremeWeek[world]
        const entry = withRememberedSharedEntry(
          record?.week === week ? withExtremeStatus(fetched, record.status) : fetched,
          world
        )
        set((state) => ({
          entries: { ...state.entries, [id]: entry },
          loadingIds: state.loadingIds.filter((loadingId) => loadingId !== id)
        }))
      }
    }
    await Promise.all(
      Array.from({ length: Math.min(MAX_CONCURRENT, targets.length) }, () => worker())
    )
    const { updates, records } = await backfillExtremeMonsterPark(
      targets,
      get().entries,
      get().extremeWeek
    )
    set((state) => ({
      extremeWeek: { ...state.extremeWeek, ...records },
      // 지난 날짜를 보는 사이 새로 받은 기록은 덮어쓰지 않는다
      entries: {
        ...state.entries,
        ...Object.fromEntries(
          Object.entries(updates).filter(
            ([id, entry]) => state.entries[id]?.fetchedAt === entry.fetchedAt
          )
        )
      }
    }))
  }
}))
