/**
 * 저장 IPC 인자 모양 검사. 핸들러는 인자를 타입 캐스팅만 하므로, 잘못된 값(배열 자리에 객체 등)이
 * 저장소 전체를 덮어쓰지 않게 여기서 먼저 막는다. 필드 하나하나가 아니라 저장 단위의 모양만 본다.
 */

type ArgsCheck = (args: unknown[]) => string | null

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

const arrayArg =
  (index = 0): ArgsCheck =>
  (args) =>
    Array.isArray(args[index]) ? null : `${index + 1}번째 인자는 배열이어야 합니다`

const objectArg =
  (index = 0): ArgsCheck =>
  (args) =>
    isPlainObject(args[index]) ? null : `${index + 1}번째 인자는 객체여야 합니다`

const nullableObjectArg =
  (index = 0): ArgsCheck =>
  (args) =>
    args[index] === null || isPlainObject(args[index])
      ? null
      : `${index + 1}번째 인자는 객체 또는 null이어야 합니다`

const optionalObjectArg =
  (index: number): ArgsCheck =>
  (args) =>
    args[index] === undefined || isPlainObject(args[index])
      ? null
      : `${index + 1}번째 인자는 객체여야 합니다`

/** 객체 인자의 필드 모양 (배열 필드·객체 필드, 선택 필드는 있으면 검사) */
function objectShape(shape: {
  arrays?: string[]
  optionalArrays?: string[]
  objects?: string[]
  nullableObjects?: string[]
}): ArgsCheck {
  return (args) => {
    const value = args[0]
    if (!isPlainObject(value)) return '1번째 인자는 객체여야 합니다'
    for (const key of shape.arrays ?? []) {
      if (!Array.isArray(value[key])) return `${key}는 배열이어야 합니다`
    }
    for (const key of shape.optionalArrays ?? []) {
      if (value[key] !== undefined && !Array.isArray(value[key])) {
        return `${key}는 배열이어야 합니다`
      }
    }
    for (const key of shape.objects ?? []) {
      if (!isPlainObject(value[key])) return `${key}는 객체여야 합니다`
    }
    for (const key of shape.nullableObjects ?? []) {
      if (value[key] !== null && !isPlainObject(value[key])) {
        return `${key}는 객체 또는 null이어야 합니다`
      }
    }
    return null
  }
}

function all(...checks: ArgsCheck[]): ArgsCheck {
  return (args) => {
    for (const check of checks) {
      const problem = check(args)
      if (problem) return problem
    }
    return null
  }
}

/** 저장 채널별 인자 검사. 저장 채널을 추가하면 여기에도 등록한다 (테스트가 누락을 잡는다) */
export const STORE_WRITE_CHECKS: Record<string, ArgsCheck> = {
  'store:set-characters': all(arrayArg(0), optionalObjectArg(1)),
  'store:set-settings': objectArg(0),
  'store:patch-settings': objectArg(0),
  'store:set-reset-timestamps': objectArg(0),
  'store:patch-reset-timestamps': objectArg(0),
  'store:set-drop-items': arrayArg(0),
  'store:set-drop-records': arrayArg(0),
  'store:set-income-history': arrayArg(0),
  'store:set-drop-state': objectShape({
    arrays: ['dropRecords', 'incomeHistory'],
    optionalArrays: ['dropItems', 'dropStorage']
  }),
  'store:set-pending-weekly-reset-record': nullableObjectArg(0),
  'store:set-boss-presets': arrayArg(0),
  'store:set-ledger-entries': arrayArg(0),
  'store:set-character-progress-history': arrayArg(0),
  'store:set-potion-session-entries': arrayArg(0),
  'store:set-potion-session-state': objectShape({
    arrays: ['potionSessionEntries', 'ledgerEntries']
  }),
  'store:patch-potion-session-state': objectArg(0),
  'store:set-notes-data': objectShape({
    arrays: ['notes', 'bossClearTimes', 'equipmentSnapshots'],
    optionalArrays: ['specGoals', 'bossParties', 'savedPartyMembers']
  }),
  'store:set-bootstrap-data': objectShape({
    arrays: [
      'characters',
      'dropItems',
      'dropRecords',
      'incomeHistory',
      'bossPresets',
      'ledgerEntries'
    ],
    optionalArrays: ['characterProgressHistory', 'potionSessionEntries'],
    objects: ['settings', 'resetTimestamps'],
    nullableObjects: ['pendingWeeklyResetRecord']
  })
}

export class InvalidIpcPayloadError extends Error {
  constructor(channel: string, problem: string) {
    super(`잘못된 저장 요청입니다 (${channel}: ${problem})`)
    this.name = 'InvalidIpcPayloadError'
  }
}

/** 저장 채널이면 인자 모양을 검사하고, 맞지 않으면 저장하지 않고 오류를 던진다 */
export function assertValidStoreWrite(channel: string, args: unknown[]): void {
  const check = STORE_WRITE_CHECKS[channel]
  if (!check) return
  const problem = check(args)
  if (problem) throw new InvalidIpcPayloadError(channel, problem)
}
