import type {
  BossPartyBoss,
  BossPartyDay,
  BossPartyMember,
  BossPartyMemo,
  Character,
  ZeroLook
} from '@shared/types'
import { formatCharacterLabel } from './characterMeta'

export const PARTY_MEMBER_REFRESH_DUE_MS = 30 * 24 * 60 * 60 * 1000

export const BOSS_PARTY_DAYS: readonly BossPartyDay[] = ['목', '금', '토', '일', '월', '화', '수']

export const BOSS_PARTY_DAY_ORDER: Record<BossPartyDay, number> = {
  목: 0,
  금: 1,
  토: 2,
  일: 3,
  월: 4,
  화: 5,
  수: 6
}

/** 요일 목록을 중복 없이 주간 순서(목~수)로 정리한다. */
export function normalizePartyDays(days: readonly unknown[] | null | undefined): BossPartyDay[] {
  if (!Array.isArray(days)) return []
  const valid = new Set(
    days.filter(
      (day): day is BossPartyDay =>
        typeof day === 'string' && Object.hasOwn(BOSS_PARTY_DAY_ORDER, day)
    )
  )
  return BOSS_PARTY_DAYS.filter((day) => valid.has(day))
}

/** 파티의 정기 요일 (여러 요일 `daysOfWeek`, 없으면 옛 단일 요일 `dayOfWeek`). 빈 배열이면 요일 미정 */
export function getPartyDays(
  party: Pick<BossPartyMemo, 'dayOfWeek' | 'daysOfWeek'>
): BossPartyDay[] {
  const days = normalizePartyDays(party.daysOfWeek)
  if (days.length > 0) return days
  return party.dayOfWeek ? normalizePartyDays([party.dayOfWeek]) : []
}

/** 저장할 요일 필드 — 여러 요일은 daysOfWeek, 옛 버전이 읽는 dayOfWeek에는 첫 요일. 비면 둘 다 뺀다 */
export function partyDayFields(
  days: readonly unknown[] | null | undefined
): Pick<BossPartyMemo, 'dayOfWeek' | 'daysOfWeek'> {
  const normalized = normalizePartyDays(days)
  if (normalized.length === 0) return {}
  return { dayOfWeek: normalized[0], daysOfWeek: normalized }
}

/** 24시간 HH:mm 형식 시각을 검증·정규화한다. */
export function normalizePartyTime(raw?: string | null): string | undefined {
  if (typeof raw !== 'string') return undefined
  const trimmed = raw.trim()
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(trimmed) ? trimmed : undefined
}

export const MAX_MEMBER_SHARE_WEIGHT = 99

/** 파티원 분배 비율을 정규화한다 (0~99, 소수 둘째 자리까지, 기본값 1은 undefined로 생략). */
export function normalizeMemberShareWeight(raw?: number | null): number | undefined {
  if (typeof raw !== 'number' || !Number.isFinite(raw) || raw < 0) return undefined
  const clamped = Math.min(MAX_MEMBER_SHARE_WEIGHT, raw)
  const rounded = Math.round(clamped * 100) / 100
  if (rounded === 0) return 0
  return rounded === 1 ? undefined : rounded
}

/** 파티원의 실제 분배 비율 값(미지정 시 1)을 반환한다. */
export function getMemberShareWeight(member: Pick<BossPartyMember, 'shareWeight'>): number {
  return normalizeMemberShareWeight(member.shareWeight) ?? 1
}

/** 파티원 중 기본(비율 1)과 다른 분배 비율이 설정된 멤버가 있는지 확인한다. */
export function hasCustomShareWeights(
  members: readonly Pick<BossPartyMember, 'shareWeight'>[]
): boolean {
  return members.some((member) => normalizeMemberShareWeight(member.shareWeight) !== undefined)
}

/** 분배 비율 표시 문자열을 반환한다 (예: 비율 1.5, 비율 1). */
export function formatShareWeight(weight: number): string {
  return `비율 ${Number(weight.toFixed(2))}`
}

/** 이름이 비어 있는 파티원을 제거하고 각 필드를 정규화한다. */
export function cleanBossPartyMembers(members: BossPartyMember[]): BossPartyMember[] {
  const cleaned: BossPartyMember[] = []
  for (const member of members) {
    const name = member.name.trim()
    if (!name) continue
    const className = member.className?.trim()
    const level =
      typeof member.level === 'number' && Number.isFinite(member.level) && member.level > 0
        ? Math.floor(member.level)
        : undefined
    const worldName = member.worldName?.trim()
    const guildName = member.guildName?.trim()
    const avatarUrl =
      typeof member.avatarUrl === 'string' && member.avatarUrl.trim()
        ? member.avatarUrl.trim()
        : undefined
    const role = member.role?.trim()
    const shareWeight = normalizeMemberShareWeight(member.shareWeight)
    const refreshedAt = member.refreshedAt?.trim()
    cleaned.push({
      name,
      ...(className ? { className } : {}),
      ...(level !== undefined ? { level } : {}),
      ...(worldName ? { worldName } : {}),
      ...(guildName ? { guildName } : {}),
      ...(avatarUrl ? { avatarUrl } : {}),
      ...(member.zeroLook ? { zeroLook: member.zeroLook } : {}),
      ...(role ? { role } : {}),
      ...(shareWeight !== undefined ? { shareWeight } : {}),
      ...(refreshedAt ? { refreshedAt } : {})
    })
  }
  return cleaned
}

/** 그 이미지를 쓰는 파티원에 제로의 알파·베타 이미지를 붙인다. 해당하는 파티원이 없으면 받은 배열 그대로 */
export function attachMemberZeroLook(
  members: BossPartyMember[],
  avatarUrl: string,
  zeroLook: ZeroLook
): BossPartyMember[] {
  if (!members.some((member) => member.avatarUrl === avatarUrl)) return members
  return members.map((member) =>
    member.avatarUrl === avatarUrl ? { ...member, zeroLook } : member
  )
}

/** 캐릭터 정보를 보스 파티원 객체로 변환한다 (ocid 등 비밀 식별자 제외). */
export function characterToBossPartyMember(
  character: Pick<Character, 'name' | 'className' | 'level' | 'worldName' | 'avatarUrl'> &
    Partial<Pick<Character, 'guildName' | 'zeroLook'>>,
  refreshedAt?: string
): BossPartyMember {
  const [cleaned] = cleanBossPartyMembers([
    {
      name: character.name,
      className: character.className ?? undefined,
      level: character.level ?? undefined,
      worldName: character.worldName ?? undefined,
      guildName: character.guildName ?? undefined,
      avatarUrl: character.avatarUrl ?? undefined,
      zeroLook: character.zeroLook ?? undefined,
      refreshedAt
    }
  ])
  return cleaned ?? { name: character.name }
}

/** 파티원 중 마지막 조회 시각이 30일을 지난 항목이 있는지 확인한다. */
export function isPartyMemberRefreshDue(
  members: readonly BossPartyMember[],
  nowMs: number = Date.now()
): boolean {
  for (const member of members) {
    if (!member.refreshedAt) continue
    const ts = Date.parse(member.refreshedAt)
    if (Number.isFinite(ts) && nowMs - ts >= PARTY_MEMBER_REFRESH_DUE_MS) {
      return true
    }
  }
  return false
}

function normalizeMemberNameKey(name: string): string {
  return name.trim().toLowerCase()
}

/** 앱에 등록된 본인 캐릭터 이름(대소문자 무시)인지 확인한다. */
export function isOwnCharacterName(
  characters: readonly Pick<Character, 'name'>[],
  name: string
): boolean {
  return findOwnCharacterByName(characters, name) !== undefined
}

/** 파티원 이름과 같은 등록 캐릭터 (대소문자·앞뒤 공백 무시, 없으면 undefined) */
export function findOwnCharacterByName<T extends Pick<Character, 'name'>>(
  characters: readonly T[],
  name: string
): T | undefined {
  const key = normalizeMemberNameKey(name)
  if (!key) return undefined
  return characters.find((c) => normalizeMemberNameKey(c.name) === key)
}

/** 파티원 칸에 보여 줄 길드: 저장된 값, 없으면 등록한 내 캐릭터의 지금 길드 */
export function resolveMemberGuildName(
  member: Pick<BossPartyMember, 'name' | 'guildName'>,
  characters: readonly Pick<Character, 'name' | 'guildName'>[]
): string | undefined {
  return (
    member.guildName?.trim() ||
    findOwnCharacterByName(characters, member.name)?.guildName?.trim() ||
    undefined
  )
}

/** 저장된 파티원 목록에 해당 이름(대소문자 무시)이 포함되어 있는지 확인한다. */
export function hasSavedPartyMember(list: readonly BossPartyMember[], name: string): boolean {
  const key = normalizeMemberNameKey(name)
  if (!key) return false
  return list.some((m) => normalizeMemberNameKey(m.name) === key)
}

/** 저장된 파티원 목록을 정제한다 (role 제거 및 이름 대소문자 무시 중복 제거). */
export function cleanSavedPartyMembers(members: readonly BossPartyMember[]): BossPartyMember[] {
  const cleaned = cleanBossPartyMembers([...members])
  const seen = new Set<string>()
  const result: BossPartyMember[] = []
  for (const member of cleaned) {
    const key = normalizeMemberNameKey(member.name)
    if (seen.has(key)) continue
    seen.add(key)
    const copy: BossPartyMember = { ...member }
    delete copy.role
    delete copy.shareWeight
    result.push(copy)
  }
  return result
}

/** 저장된 파티원 목록에 대상을 추가하거나 동일 이름 항목을 최신 정보로 교체한다. */
export function upsertSavedPartyMember(
  list: readonly BossPartyMember[],
  member: BossPartyMember
): BossPartyMember[] {
  const [cleaned] = cleanSavedPartyMembers([member])
  if (!cleaned) return [...list]
  const key = normalizeMemberNameKey(cleaned.name)
  const index = list.findIndex((item) => normalizeMemberNameKey(item.name) === key)
  if (index >= 0) {
    return list.map((item, idx) => (idx === index ? cleaned : item))
  }
  return [cleaned, ...list]
}

/** 저장된 파티원 목록에서 이름(대소문자 무시)이 일치하는 항목을 제거한다. */
export function removeSavedPartyMemberByName(
  list: readonly BossPartyMember[],
  name: string
): BossPartyMember[] {
  const key = normalizeMemberNameKey(name)
  if (!key) return [...list]
  return list.filter((item) => normalizeMemberNameKey(item.name) !== key)
}

export function formatPartySchedule(days: readonly BossPartyDay[], time?: string): string | null {
  const validTime = normalizePartyTime(time)
  const dayText = days.join('·')
  if (dayText && validTime) return `${dayText} ${validTime}`
  if (dayText) return `매주 ${dayText}`
  if (validTime) return validTime
  return null
}

/** 보스 목록에서 비정상 항목과 동일 보스 중복(bossName 기준, 다른 난이도 포함)을 제거한다. */
export function cleanBossPartyBosses(bosses: readonly BossPartyBoss[]): BossPartyBoss[] {
  const seen = new Set<string>()
  const cleaned: BossPartyBoss[] = []
  for (const boss of bosses) {
    const bossKey = boss.bossKey.trim()
    const bossName = boss.bossName.trim()
    if (!bossKey || !bossName || seen.has(bossName)) continue
    seen.add(bossName)
    cleaned.push({ bossKey, bossName, difficulty: boss.difficulty })
  }
  return cleaned
}

/** 다중 보스 목록을 반환한다 (구버전 단일 보스 데이터 하위 호환). */
export function getPartyBosses(
  party: Pick<BossPartyMemo, 'bossKey' | 'bossName' | 'difficulty' | 'bosses'>
): BossPartyBoss[] {
  if (party.bosses && party.bosses.length > 0) {
    const cleaned = cleanBossPartyBosses(party.bosses)
    if (cleaned.length > 0) return cleaned
  }
  return [
    {
      bossKey: party.bossKey,
      bossName: party.bossName,
      difficulty: party.difficulty
    }
  ]
}

/** 선택된 보스 목록으로 기본 파티 이름을 만든다. */
export function buildDefaultPartyTitle(bosses: readonly BossPartyBoss[]): string {
  const first = bosses[0]
  if (!first) return '보스 파티'
  if (bosses.length === 1) return `${first.bossName} ${first.difficulty} 파티`
  return `${first.bossName} 외 ${bosses.length - 1}종 파티`
}

/**
 * 요일 지정 파티(주간 초기화 기준 목~수 → 시각 오름차순)를 먼저 두고,
 * 요일 미지정 파티는 시각 지정 우선 후 최신순으로 정렬한다.
 */
export function sortBossParties(parties: BossPartyMemo[]): BossPartyMemo[] {
  return [...parties].sort((a, b) => {
    const aFirst = getPartyDays(a)[0]
    const bFirst = getPartyDays(b)[0]
    const aDay = aFirst ? BOSS_PARTY_DAY_ORDER[aFirst] : 99
    const bDay = bFirst ? BOSS_PARTY_DAY_ORDER[bFirst] : 99
    if (aDay !== bDay) return aDay - bDay

    const aTime = normalizePartyTime(a.time) ?? '99:99'
    const bTime = normalizePartyTime(b.time) ?? '99:99'
    if (aTime !== bTime) return aTime.localeCompare(bTime)

    return b.createdAt.localeCompare(a.createdAt)
  })
}

/** 보스 파티 고르기 목록의 글자 `파티 이름 (월드 │ 캐릭터) · N인` — 괄호는 늘 내 캐릭터, 인원은 맨 뒤 (모르면 뺀다) */
export function formatBossPartyOption(
  party: Pick<BossPartyMemo, 'title' | 'characterName' | 'worldName'>,
  memberCount: number | null
): string {
  const character = party.characterName
    ? ` (${formatCharacterLabel(party.characterName, party.worldName)})`
    : ''
  return `${party.title}${character}${memberCount ? ` · ${memberCount}인` : ''}`
}
