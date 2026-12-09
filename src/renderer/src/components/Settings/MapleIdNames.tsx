import React, { useMemo, useState } from 'react'
import { Check, IdCard, Pencil, X } from 'lucide-react'
import type { Character, ProfileMapleIdCharacter } from '@shared/types'
import { IconButton } from '../../design-system'
import { MAPLE_ID_NAME_MAX_LENGTH, useSettingsStore } from '../../stores/settingsStore'
import { listCharacterMapleIds, type MapleIdScopeOption } from '../../utils/worldScope'

/** 메이플 ID 한 줄 — 이름(없으면 대표 캐릭터 `외 N`) · 월드 · 캐릭터 수, editable이면 연필 단추로 이름을 바꾼다 */
function MapleIdNameRow({
  option,
  characterCount,
  editable
}: {
  option: MapleIdScopeOption
  characterCount: number
  editable: boolean
}): React.JSX.Element {
  const setMapleIdName = useSettingsStore((state) => state.setMapleIdName)
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState('')

  const save = async (): Promise<void> => {
    await setMapleIdName(option.mapleIdGroup, draft)
    setEditing(false)
  }

  return (
    // 한 줄: 신분증 아이콘 · 이름 · 월드·캐릭터 수 (계정 줄과 구별되게 작고 가볍게)
    <li data-maple-id-row className="group flex min-h-8 items-center gap-2">
      <IdCard size={14} className="shrink-0 text-gray-400 dark:text-gray-500" />
      {editing ? (
        <form
          onSubmit={(event) => {
            event.preventDefault()
            void save()
          }}
          className="flex min-w-0 flex-1 items-center gap-1"
        >
          {/* 비워서 저장하면 대표 캐릭터 이름으로 돌아간다 (예시로 보여 준다) */}
          <input
            autoFocus
            aria-label={`${option.label} 새 이름`}
            value={draft}
            maxLength={MAPLE_ID_NAME_MAX_LENGTH}
            placeholder={option.defaultLabel}
            onChange={(event) => setDraft(event.target.value)}
            onKeyDown={(event) => event.key === 'Escape' && setEditing(false)}
            className="min-w-0 flex-1 rounded-lg border border-gray-300 bg-white px-2 py-1 text-xs text-gray-900 placeholder:text-gray-400 focus:border-blue-500 focus:outline-none dark:border-gray-600 dark:bg-gray-900 dark:text-gray-100"
          />
          <IconButton type="submit" icon={Check} aria-label="이름 저장" title="저장" />
          <IconButton icon={X} aria-label="취소" title="취소" onClick={() => setEditing(false)} />
        </form>
      ) : (
        <>
          <p className="flex min-w-0 flex-1 items-baseline gap-2">
            <span className="shrink-0 text-xs font-semibold text-gray-700 dark:text-gray-200">
              {option.label}
            </span>
            <span className="truncate text-[11px] text-gray-500 dark:text-gray-400">
              {option.worldNames.join(' · ')} · 캐릭터 {characterCount}
            </span>
          </p>
          {editable && (
            // 계정 이름 연필과 구별되게 작고 흐리게 (줄에 올리면 진해진다)
            <IconButton
              icon={Pencil}
              size="xs"
              iconSize={13}
              tone="muted"
              className="opacity-60 group-hover:opacity-100 focus-visible:opacity-100"
              aria-label={`${option.label} 이름 바꾸기`}
              title="이름 바꾸기"
              onClick={() => {
                setDraft(option.customName)
                setEditing(true)
              }}
            />
          )}
        </>
      )}
    </li>
  )
}

/**
 * 계정 줄을 펼치면 보이는 그 계정의 메이플 ID 목록 (설정 > 계정).
 * 메이플 ID는 화면에 쓸 수 없어 대표 캐릭터로 부르고, 사용자가 이름을 붙일 수 있다 (설정 mapleIdNames) —
 * 이름은 그 계정 설정에 저장되므로 사용 중인 계정에서만 바꾼다(editable)
 */
export function MapleIdList({
  characters,
  mapleIdNames,
  editable
}: {
  characters: readonly (Character | ProfileMapleIdCharacter)[]
  mapleIdNames: Readonly<Record<string, string>>
  editable: boolean
}): React.JSX.Element {
  // 계정 요약의 캐릭터는 Character의 일부(이름·레벨·월드·메이플 ID)라 목록 계산에 그대로 쓴다
  const list = characters as readonly Character[]
  const options = useMemo(() => listCharacterMapleIds(list, mapleIdNames), [list, mapleIdNames])
  const countOf = (option: MapleIdScopeOption): number =>
    list.filter((character) => character.mapleIdGroup === option.mapleIdGroup).length

  if (options.length === 0) {
    return (
      <p data-maple-id-empty className="py-1.5 text-[11px] text-gray-500 dark:text-gray-400">
        메이플 ID 정보 없음
      </p>
    )
  }
  return (
    <ul data-maple-id-names>
      {options.map((option) => (
        <MapleIdNameRow
          key={option.scope}
          option={option}
          characterCount={countOf(option)}
          editable={editable}
        />
      ))}
    </ul>
  )
}
