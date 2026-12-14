import { useState } from 'react'
import { cx } from '../../design-system'
import CharacterFace from '../Common/CharacterFace'
import {
  partyWeightKey,
  type AdjustablePartyMember,
  type PartyWeightOverrides
} from '../../utils/partyDrops'

const MAX_WEIGHT = 99

function formatWeight(weight: number): string {
  return String(Number(weight.toFixed(2)))
}

/**
 * 연결한 파티의 분배 배율 — 판매자(나)와 파티원의 파티 설정 배율을 보여 주고,
 * 이번 드롭에서만 바꿀 수 있다 (0이면 분배에서 빠진다)
 */
export default function PartyShareWeightEditor({
  seller,
  members,
  overrides,
  onChange,
  avatarOf
}: {
  /** 판매자로 분배받는 파티원 (`getSellerShareMember`, 파티원에 없으면 null) */
  seller: AdjustablePartyMember | null
  /** 배율을 고칠 수 있는 다른 파티원 (`getAdjustablePartyMembers`) */
  members: readonly AdjustablePartyMember[]
  overrides: PartyWeightOverrides
  onChange: (next: PartyWeightOverrides) => void
  /** 주면 이름 앞에 얼굴을 보여 준다 (파티원 이름 → 캐릭터 이미지) */
  avatarOf?: (memberName: string) => string | null
}): React.JSX.Element | null {
  /** 입력 중인 글자 (소수점까지 치는 동안) */
  const [drafts, setDrafts] = useState<Record<string, string>>({})
  if (members.length === 0) return null
  const changedCount = Object.keys(overrides).length

  function handleInput(member: AdjustablePartyMember, raw: string): void {
    const key = partyWeightKey(member.name)
    const cleaned = raw.replace(/[^0-9.]/g, '').replace(/(\..*)\./g, '$1')
    setDrafts((prev) => ({ ...prev, [key]: cleaned }))
    if (cleaned === '' || cleaned.endsWith('.')) return
    const value = Math.min(MAX_WEIGHT, Math.round(Number(cleaned) * 100) / 100)
    if (!Number.isFinite(value)) return
    const next = { ...overrides }
    if (value === member.weight) delete next[key]
    else next[key] = value
    onChange(next)
  }

  function clearDraft(member: AdjustablePartyMember): void {
    const key = partyWeightKey(member.name)
    setDrafts((prev) => {
      const next = { ...prev }
      delete next[key]
      return next
    })
  }

  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5" data-party-weights>
      <span className="text-[11px] font-semibold text-gray-500 dark:text-gray-400">분배 배율</span>
      {(seller ? [seller, ...members] : members).map((member) => {
        const key = partyWeightKey(member.name)
        const isSeller = member === seller
        const weight = overrides[key] ?? member.weight
        const changed = key in overrides
        const excluded = weight === 0
        return (
          <label
            key={key}
            className="inline-flex items-center gap-1.5 text-[11px]"
            data-party-weight-member={member.name}
          >
            {avatarOf && (
              <CharacterFace
                avatarUrl={avatarOf(member.name)}
                iconSize={14}
                className="h-8 w-8 rounded-lg"
              />
            )}
            <span
              className={cx(
                'max-w-28 truncate',
                excluded
                  ? 'text-rose-500 line-through dark:text-rose-400'
                  : changed
                    ? 'font-semibold text-blue-600 dark:text-blue-400'
                    : 'text-gray-600 dark:text-gray-300'
              )}
              title={member.name}
            >
              {member.name}
              {isSeller && <span className="ml-0.5 font-normal text-gray-400">(나)</span>}
            </span>
            <input
              value={drafts[key] ?? formatWeight(weight)}
              onChange={(event) => handleInput(member, event.target.value)}
              onBlur={() => clearDraft(member)}
              inputMode="decimal"
              aria-label={`${member.name} 분배 배율`}
              className={cx(
                'h-6 w-11 rounded border bg-white px-1 text-center text-[11px] font-semibold tabular-nums focus:ring-1 focus:ring-blue-400 focus:outline-none dark:bg-gray-800',
                changed
                  ? 'border-blue-300 text-blue-700 dark:border-blue-500/60 dark:text-blue-300'
                  : 'border-gray-300 text-gray-800 dark:border-gray-600 dark:text-gray-100'
              )}
            />
          </label>
        )
      })}
      {changedCount > 0 && (
        <button
          type="button"
          onClick={() => {
            setDrafts({})
            onChange({})
          }}
          className="cursor-pointer text-[11px] font-medium text-gray-500 underline-offset-2 hover:text-gray-700 hover:underline dark:text-gray-400 dark:hover:text-gray-200"
          data-party-weights-reset
        >
          기본값
        </button>
      )}
    </div>
  )
}
