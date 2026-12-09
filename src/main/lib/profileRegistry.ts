import {
  DEFAULT_PROFILE_ID,
  MAX_PROFILES,
  PROFILE_LABEL_MAX_LENGTH,
  type UserProfile
} from '@shared/types'
import { parseUserProgress, type UserProgress } from '@shared/attendance'

/**
 * 계정 목록 (userData/profiles.json). 파일 읽기·쓰기는 ./profiles.ts가 하고, 여기는 목록을 바꾸는 순수 함수만 둔다.
 * - 계정마다 SQLite 파일이 따로 있다. 처음부터 있던 데이터(app-data.db)가 기본 계정(DEFAULT_PROFILE_ID)이라
 *   기존 사용자는 데이터를 옮기지 않는다.
 * - 유저 프로필(닉네임·이미지)은 계정과 관계없이 하나라 목록 파일에 함께 둔다(user). 아직 없으면(예전 버전에서
 *   올라온 경우) ./profiles.ts가 첫 번째 계정 설정의 닉네임·이미지를 한 번 옮겨 온다.
 * - 바꾼 목록을 돌려주고 원래 목록은 고치지 않는다. 잘못된 요청은 사용자에게 보여 줄 문장으로 오류를 던진다.
 */

export interface ProfileRecord {
  id: string
  label: string
  createdAt: string
}

export interface ProfileRegistry {
  version: 1
  activeProfileId: string
  profiles: ProfileRecord[]
  /** 모든 계정이 함께 쓰는 유저 프로필. 없으면 아직 옮겨 오지 않은 것 */
  user?: UserProfile
  /** 모든 계정이 함께 쓰는 출석·레벨·펫 (@shared/attendance). 없으면 아직 출석한 적 없음 */
  progress?: UserProgress
}

/** 닉네임 최대 글자 수 (화면은 한글 8자·영문 16자로 더 좁게 제한한다 — 여기는 저장 안전 한도) */
const USER_NICKNAME_MAX_LENGTH = 40
/** 프로필 이미지(data URL) 최대 길이 — 화면이 128px로 줄여 저장하므로 보통 수십 KB */
const USER_AVATAR_MAX_LENGTH = 2_000_000

/** 저장할 수 있는 모양으로 맞춘다. 닉네임은 문자열(앞뒤 공백 제거), 이미지는 data:image/ URL만 — 아니면 빈 값 */
export function parseUserProfile(value: unknown): UserProfile {
  const record = value && typeof value === 'object' ? (value as Record<string, unknown>) : {}
  const nickname =
    typeof record.nickname === 'string'
      ? [...record.nickname.trim()].slice(0, USER_NICKNAME_MAX_LENGTH).join('')
      : ''
  const avatar =
    typeof record.avatar === 'string' &&
    record.avatar.startsWith('data:image/') &&
    record.avatar.length <= USER_AVATAR_MAX_LENGTH
      ? record.avatar
      : ''
  return { nickname, avatar }
}

/** 유저 프로필 일부를 바꾼다 (보내지 않은 항목은 그대로) */
export function updateUserProfile(
  registry: ProfileRegistry,
  patch: Partial<UserProfile>
): { registry: ProfileRegistry; user: UserProfile } {
  const current = registry.user ?? { nickname: '', avatar: '' }
  const user = parseUserProfile({ ...current, ...patch })
  if (patch.avatar !== undefined && patch.avatar !== '' && user.avatar === '') {
    throw new Error('프로필 이미지를 저장할 수 없습니다.')
  }
  return { registry: { ...registry, user }, user }
}

/** 기본 계정이 아닌 계정 id — 파일 이름에 들어가므로 영문 소문자·숫자만 */
const PROFILE_ID_PATTERN = /^[a-z0-9]{6,32}$/

export function isValidProfileId(id: unknown): id is string {
  return typeof id === 'string' && (id === DEFAULT_PROFILE_ID || PROFILE_ID_PATTERN.test(id))
}

export function createDefaultRegistry(nowIso: string): ProfileRegistry {
  return {
    version: 1,
    activeProfileId: DEFAULT_PROFILE_ID,
    profiles: [{ id: DEFAULT_PROFILE_ID, label: '계정 1', createdAt: nowIso }]
  }
}

function collapseLabel(label: unknown): string {
  return typeof label === 'string' ? label.trim().replace(/\s+/g, ' ') : ''
}

/** 앞뒤 공백을 지우고 연속 공백을 하나로. 비었거나 너무 길면 오류 */
export function normalizeProfileLabel(label: unknown): string {
  const normalized = collapseLabel(label)
  if (!normalized) throw new Error('계정 이름을 입력하세요.')
  if ([...normalized].length > PROFILE_LABEL_MAX_LENGTH) {
    throw new Error(`계정 이름은 ${PROFILE_LABEL_MAX_LENGTH}자 이하로 입력하세요.`)
  }
  return normalized
}

/**
 * 파일에서 읽은 값을 검사해 목록으로 만든다. 깨졌거나 비었으면 기본 목록.
 * 잘못된 항목·같은 id는 버리고, 기본 계정이 없으면 맨 앞에 되살리며, 활성 계정이 없으면 기본 계정으로 돌린다
 */
export function parseProfileRegistry(value: unknown, nowIso: string): ProfileRegistry {
  const fallback = createDefaultRegistry(nowIso)
  if (!value || typeof value !== 'object') return fallback
  const record = value as Record<string, unknown>
  const profiles: ProfileRecord[] = []
  const seen = new Set<string>()
  for (const item of Array.isArray(record.profiles) ? record.profiles : []) {
    if (!item || typeof item !== 'object') continue
    const { id, label, createdAt } = item as Record<string, unknown>
    if (!isValidProfileId(id) || seen.has(id)) continue
    // 저장된 이름이 지금 제한보다 길면(예전 제한 20자) 계정을 버리지 않고 앞부분만 남긴다
    const collapsed = collapseLabel(label)
    if (!collapsed) continue
    const normalizedLabel = [...collapsed].slice(0, PROFILE_LABEL_MAX_LENGTH).join('').trim()
    seen.add(id)
    profiles.push({
      id,
      label: normalizedLabel,
      createdAt: typeof createdAt === 'string' ? createdAt : nowIso
    })
  }
  if (!seen.has(DEFAULT_PROFILE_ID)) profiles.unshift(fallback.profiles[0])
  const trimmed = profiles.slice(0, MAX_PROFILES)
  const activeProfileId =
    typeof record.activeProfileId === 'string' &&
    trimmed.some((profile) => profile.id === record.activeProfileId)
      ? record.activeProfileId
      : DEFAULT_PROFILE_ID
  return {
    version: 1,
    activeProfileId,
    profiles: trimmed,
    ...(record.user !== undefined ? { user: parseUserProfile(record.user) } : {}),
    ...(record.progress !== undefined ? { progress: parseUserProgress(record.progress) } : {})
  }
}

function assertUniqueLabel(registry: ProfileRegistry, label: string, exceptId?: string): void {
  const lower = label.toLowerCase()
  const duplicate = registry.profiles.some(
    (profile) => profile.id !== exceptId && profile.label.toLowerCase() === lower
  )
  if (duplicate) throw new Error('같은 이름의 계정이 이미 있습니다.')
}

function findProfile(registry: ProfileRegistry, id: unknown): ProfileRecord {
  const profile = registry.profiles.find((item) => item.id === id)
  if (!profile) throw new Error('계정을 찾을 수 없습니다.')
  return profile
}

/** 새 계정을 목록 끝에 더한다 (활성 계정은 바꾸지 않는다) */
export function addProfile(
  registry: ProfileRegistry,
  input: { id: string; label: unknown; nowIso: string }
): { registry: ProfileRegistry; profile: ProfileRecord } {
  if (registry.profiles.length >= MAX_PROFILES) {
    throw new Error(`계정은 최대 ${MAX_PROFILES}개까지 만들 수 있습니다.`)
  }
  if (!isValidProfileId(input.id) || input.id === DEFAULT_PROFILE_ID) {
    throw new Error('계정 id가 올바르지 않습니다.')
  }
  if (registry.profiles.some((profile) => profile.id === input.id)) {
    throw new Error('이미 있는 계정 id입니다.')
  }
  const label = normalizeProfileLabel(input.label)
  assertUniqueLabel(registry, label)
  const profile: ProfileRecord = { id: input.id, label, createdAt: input.nowIso }
  return { registry: { ...registry, profiles: [...registry.profiles, profile] }, profile }
}

export function renameProfile(
  registry: ProfileRegistry,
  id: unknown,
  label: unknown
): { registry: ProfileRegistry; profile: ProfileRecord } {
  findProfile(registry, id)
  const normalized = normalizeProfileLabel(label)
  assertUniqueLabel(registry, normalized, id as string)
  let renamed: ProfileRecord | null = null
  const profiles = registry.profiles.map((profile) => {
    if (profile.id !== id) return profile
    renamed = { ...profile, label: normalized }
    return renamed
  })
  return { registry: { ...registry, profiles }, profile: renamed! }
}

/** 계정을 목록에서 뺀다. 기본 계정과 지금 쓰는 계정은 지울 수 없다 */
export function removeProfile(
  registry: ProfileRegistry,
  id: unknown
): { registry: ProfileRegistry; profile: ProfileRecord } {
  const profile = findProfile(registry, id)
  if (profile.id === DEFAULT_PROFILE_ID) throw new Error('첫 번째 계정은 지울 수 없습니다.')
  if (profile.id === registry.activeProfileId) {
    throw new Error('지금 사용 중인 계정은 지울 수 없습니다. 다른 계정으로 바꾼 뒤 지우세요.')
  }
  return {
    registry: { ...registry, profiles: registry.profiles.filter((item) => item.id !== id) },
    profile
  }
}

/** 지운 계정 백업 파일 이름(확장자 제외): `<계정 id>-<지운 시각, ISO의 :·.을 -로>` */
const DELETED_BACKUP_PATTERN =
  /^([a-z0-9]{6,32})-(\d{4}-\d{2}-\d{2})T(\d{2})-(\d{2})-(\d{2})-(\d{3})Z$/

/** 지운 계정 백업 이름을 읽는다. 형식이 다르거나 기본 계정이면 null (경로 문자가 들어갈 수 없다) */
export function parseDeletedProfileBackupId(
  backupId: unknown
): { profileId: string; deletedAt: string } | null {
  if (typeof backupId !== 'string') return null
  const match = DELETED_BACKUP_PATTERN.exec(backupId)
  if (!match || match[1] === DEFAULT_PROFILE_ID) return null
  const [, profileId, date, hours, minutes, seconds, millis] = match
  return { profileId, deletedAt: `${date}T${hours}:${minutes}:${seconds}.${millis}Z` }
}

/** 되살릴 계정 이름 — 지울 때 이름을 쓸 수 있으면 그대로, 아니면(없음·겹침) 쓰지 않은 "복구 N" */
export function pickRestoredProfileLabel(
  registry: ProfileRegistry,
  preferred: string | null
): string {
  const used = new Set(registry.profiles.map((profile) => profile.label.toLowerCase()))
  try {
    const label = normalizeProfileLabel(preferred)
    if (!used.has(label.toLowerCase())) return label
  } catch {
    // 이름이 없거나 형식이 맞지 않으면 아래 기본 이름
  }
  for (let n = 1; ; n += 1) {
    const label = `복구 ${n}`
    if (!used.has(label.toLowerCase())) return label
  }
}

export function setActiveProfile(registry: ProfileRegistry, id: unknown): ProfileRegistry {
  const profile = findProfile(registry, id)
  return { ...registry, activeProfileId: profile.id }
}
