import React, { useEffect, useMemo, useRef, useState } from 'react'
import { Users } from 'lucide-react'
import { useShallow } from 'zustand/react/shallow'
import { cx } from '../../design-system'
import { useCharacterStore } from '../../stores/characterStore'
import { useDropStore } from '../../stores/dropStore'
import { useLedgerStore } from '../../stores/ledgerStore'
import { useWorldFilterStore } from '../../stores/worldFilterStore'
import { useBossMap } from '../../hooks/useBossMap'
import { useWorldScope } from '../../hooks/useWorldScope'
import { formatMeso } from '../../utils/incomeCalculator'
import {
  ALL_WORLDS,
  summarizeWeekIncomeByWorld,
  type WorldWeekIncome
} from '../../utils/worldScope'
import WorldIcon from './WorldIcon'

interface SwitcherRow {
  value: string
  /** 줄 앞에 붙일 월드 아이콘 (전체는 빈 배열) */
  worldNames: string[]
  name: string
  amount: number
  title: string
  /** 메이플 ID 줄 — 줄 이름 아래에 그 ID의 월드를 작게 적는다 */
  isMapleId?: boolean
}

function SwitcherItem({
  row,
  active,
  onSelect
}: {
  row: SwitcherRow
  active: boolean
  onSelect: () => void
}): React.JSX.Element {
  return (
    <button
      type="button"
      role="menuitemradio"
      aria-checked={active}
      title={row.title}
      onClick={onSelect}
      className={cx(
        'flex w-full items-center gap-2.5 rounded-lg px-2 py-1.5 text-left transition',
        active ? 'bg-blue-50 dark:bg-blue-500/10' : 'hover:bg-gray-100 dark:hover:bg-gray-700'
      )}
    >
      {row.isMapleId ? (
        <span className="flex h-[18px] w-[18px] shrink-0 items-center justify-center text-gray-500 dark:text-gray-400">
          <Users size={15} />
        </span>
      ) : (
        <WorldIcon worldName={row.worldNames[0] ?? null} size={18} />
      )}
      <span className="min-w-0 flex-1">
        <span className="block truncate text-xs font-bold text-gray-800 dark:text-gray-100">
          {row.name}
        </span>
        {row.isMapleId && row.worldNames.length > 0 && (
          <span className="block truncate text-[10px] text-gray-400 dark:text-gray-500">
            {row.worldNames.join(' · ')}
          </span>
        )}
      </span>
      <span className="shrink-0 text-xs font-medium text-gray-500 tabular-nums dark:text-gray-400">
        {formatMeso(row.amount)}
      </span>
    </button>
  )
}

/**
 * 사이드바 계정 단추 아래 월드 보기 단추 (고를 월드가 둘 이상이거나 메이플 ID가 둘 이상일 때만 보인다).
 * 지금은 캐릭터가 없고 기록에만 남은 월드(리프로 떠난 월드)는 `지난 월드` 묶음에 둔다.
 * 메이플 ID가 둘 이상이면 목록 아래 `메이플 ID` 묶음(대표 캐릭터 이름 · 그 ID의 월드)으로도 고를 수 있다.
 * 누르면 계정 메뉴처럼 오른쪽에 `전체 / 월드…` 목록이 열리고, 줄마다 그 월드의 이번 주 실현 수익
 * (보스 처치 + 드롭 + 가계부) 소계를 단다. 고른 월드로 대시보드·수익 현황·드롭·가계부·사냥 기록·캘린더를 거른다.
 * 캐릭터 한 명을 보는 화면(enabled = false)에서는 흐리게 두고 열지 않는다.
 */
export default function WorldSwitcher({ enabled }: { enabled: boolean }): React.JSX.Element | null {
  const { world, worlds, pastWorlds, mapleIds, isFiltered, isMapleIdView } = useWorldScope()
  // 메이플 ID 보기는 메이플 ID가 둘 이상일 때만 고를 수 있다 (useWorldScope와 같은 기준)
  const idOptions = useMemo(() => (mapleIds.length >= 2 ? mapleIds : []), [mapleIds])
  const worldOptions = useMemo(
    () => (worlds.length + pastWorlds.length >= 2 ? [...worlds, ...pastWorlds] : []),
    [worlds, pastWorlds]
  )
  const setWorld = useWorldFilterStore((state) => state.setWorld)
  const characters = useCharacterStore((state) => state.characters)
  const { records, items } = useDropStore(
    useShallow((state) => ({ records: state.records, items: state.items }))
  )
  const ledgerEntries = useLedgerStore((state) => state.entries)
  const bossMap = useBossMap()
  const [open, setOpen] = useState(false)
  const rootRef = useRef<HTMLDivElement>(null)
  const buttonRef = useRef<HTMLButtonElement>(null)
  // 사이드바는 세로로 스크롤되는 영역이라 메뉴를 창 기준(fixed)으로 단추 오른쪽에 띄운다 (AccountSwitcher와 같다)
  const [menuPosition, setMenuPosition] = useState<{ top: string; left: number } | null>(null)
  const isOpen = open && enabled

  useEffect(() => {
    if (!isOpen) return
    const onPointerDown = (event: MouseEvent): void => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false)
    }
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') setOpen(false)
    }
    document.addEventListener('mousedown', onPointerDown)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('mousedown', onPointerDown)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [isOpen])

  // 월드·메이플 ID마다 이번 주 실현 수익 소계 (같은 계산에 보기 값만 다르게 넘긴다)
  const scopes = useMemo(
    () => [...worldOptions, ...idOptions.map((option) => option.scope)],
    [worldOptions, idOptions]
  )
  const subtotals = useMemo(
    () =>
      scopes.length === 0
        ? []
        : summarizeWeekIncomeByWorld({
            worlds: scopes,
            characters,
            records,
            items,
            ledgerEntries,
            bossMap
          }),
    [scopes, characters, records, items, ledgerEntries, bossMap]
  )

  if (worldOptions.length === 0 && idOptions.length === 0) return null

  const subtotalOf = (scope: string): WorldWeekIncome | undefined =>
    subtotals.find((subtotal) => subtotal.world === scope)
  const describe = (name: string, subtotal: WorldWeekIncome | undefined): string =>
    subtotal
      ? `${name} · 이번 주 실현 수익 ${formatMeso(subtotal.total)} (보스 ${formatMeso(subtotal.crystal)} · 드롭 ${formatMeso(subtotal.drop)} · 가계부 ${formatMeso(subtotal.ledgerNet)})`
      : name
  // 전체 합계는 월드(지난 월드 포함, 없으면 메이플 ID) 소계의 합 — 둘 다 모든 기록을 한 번씩 나눈다
  const totalSource = worldOptions.length > 0 ? worldOptions : idOptions.map((o) => o.scope)
  const total = totalSource.reduce((sum, scope) => sum + (subtotalOf(scope)?.total ?? 0), 0)
  const allRow: SwitcherRow = {
    value: ALL_WORLDS,
    worldNames: [],
    name: '전체 보기',
    amount: total,
    title: `모든 월드 · 이번 주 실현 수익 ${formatMeso(total)}`
  }
  const toWorldRow = (worldName: string): SwitcherRow => ({
    value: worldName,
    worldNames: [worldName],
    name: worldName,
    amount: subtotalOf(worldName)?.total ?? 0,
    title: describe(worldName, subtotalOf(worldName))
  })
  const worldRows = worldOptions.filter((name) => worlds.includes(name)).map(toWorldRow)
  const pastRows = worldOptions.filter((name) => pastWorlds.includes(name)).map(toWorldRow)
  const idRows: SwitcherRow[] = idOptions.map((option) => ({
    value: option.scope,
    worldNames: option.worldNames,
    name: option.label,
    amount: subtotalOf(option.scope)?.total ?? 0,
    title: describe(`${option.label} (${option.worldNames.join(' · ')})`, subtotalOf(option.scope)),
    isMapleId: true
  }))
  const selectedId = idOptions.find((option) => option.scope === world)
  const label = !isFiltered ? '전체' : (selectedId?.label ?? world)
  // 사이드바 단추는 좁아 메이플 ID는 대표 캐릭터 이름만 적는다 (`외 N`은 메뉴·툴팁에)
  const buttonLabel = selectedId?.representativeName || label

  // 이미 고른 월드(메이플 ID)를 다시 누르면 선택을 풀어 전체 보기로 돌아간다
  const selectScope = (value: string): void => {
    setWorld(value !== ALL_WORLDS && value === world ? ALL_WORLDS : value)
    setOpen(false)
  }

  const toggleMenu = (): void => {
    if (!enabled) return
    const rect = buttonRef.current?.getBoundingClientRect()
    // 사이드바가 스크롤돼 단추가 제목 표시줄 밑으로 올라가도 메뉴는 제목 표시줄(창 끌기 영역) 아래에 둔다
    if (rect)
      setMenuPosition({ top: `max(${rect.top}px, var(--title-bar-height))`, left: rect.right + 8 })
    setOpen((prev) => !prev)
  }

  return (
    // 계정 단추(mb-3) 바로 아래에 붙인다: 사이드바 간격(gap-2)과 계정 단추 아래 여백을 당겨 4px만 남긴다
    <div ref={rootRef} className="relative -mt-4 mb-3">
      <button
        ref={buttonRef}
        type="button"
        aria-haspopup="menu"
        aria-expanded={isOpen}
        aria-disabled={!enabled}
        aria-label={`월드 보기: ${isFiltered ? label : '모든 월드'}`}
        title={
          enabled
            ? `월드 보기: ${isFiltered ? `${label}만 보는 중` : '모든 월드'} · 누르면 월드를 고릅니다`
            : '이 화면은 캐릭터 한 명을 보는 화면이라 월드 보기를 쓰지 않습니다'
        }
        onClick={toggleMenu}
        className={cx(
          'flex flex-col items-center gap-0.5 rounded-xl p-1 transition',
          !enabled
            ? 'cursor-not-allowed opacity-40'
            : isOpen
              ? 'bg-gray-100 dark:bg-gray-700'
              : 'hover:bg-gray-100 dark:hover:bg-gray-700'
        )}
      >
        {/* 월드를 골라 거르는 중이면 파란 테두리로 알린다 */}
        <span
          className={cx(
            'flex h-9 w-9 items-center justify-center rounded-full border',
            isFiltered
              ? 'border-blue-500 bg-blue-50 ring-2 ring-blue-500/30 dark:border-blue-400 dark:bg-blue-500/15'
              : 'border-gray-200 bg-gray-50 dark:border-gray-600 dark:bg-gray-700/60'
          )}
        >
          {isMapleIdView ? (
            <Users size={18} className="text-blue-600 dark:text-blue-300" />
          ) : (
            <WorldIcon worldName={isFiltered ? world : null} size={20} />
          )}
        </span>
        {/* 좁은 단추라 한 줄에 다 안 들어가면 두 줄로 넘긴다 (캐릭터 이름은 최대 6글자라 두 줄이면 들어간다) */}
        <span
          data-world-switcher-label
          className={cx(
            'line-clamp-2 max-w-[48px] break-all text-center text-[9px] leading-tight font-semibold',
            isFiltered ? 'text-blue-600 dark:text-blue-300' : 'text-gray-500 dark:text-gray-400'
          )}
        >
          {buttonLabel}
        </span>
      </button>

      {isOpen && (
        <div
          role="menu"
          aria-label="월드 보기"
          style={menuPosition ?? undefined}
          className="fixed z-50 w-64 rounded-xl border border-gray-200 bg-white p-2 shadow-xl dark:border-gray-700 dark:bg-gray-800"
        >
          <div className="mb-1 flex items-center justify-between px-1.5 text-[11px] font-semibold text-gray-400 dark:text-gray-500">
            <span>월드 보기</span>
            <span>이번 주 실현 수익</span>
          </div>
          <div className="space-y-0.5">
            {[allRow, ...worldRows].map((row) => (
              <SwitcherItem
                key={row.value || 'all'}
                row={row}
                active={row.value === world}
                onSelect={() => selectScope(row.value)}
              />
            ))}
          </div>
          {[
            { id: 'past-worlds', title: '지난 월드', rows: pastRows },
            { id: 'maple-ids', title: '메이플 ID', rows: idRows }
          ]
            .filter((section) => section.rows.length > 0)
            .map((section) => (
              <React.Fragment key={section.id}>
                <div className="mb-1 mt-2 border-t border-gray-100 px-1.5 pt-2 text-[11px] font-semibold text-gray-400 dark:border-gray-700 dark:text-gray-500">
                  {section.title}
                </div>
                <div className="space-y-0.5" data-world-switcher-section={section.id}>
                  {section.rows.map((row) => (
                    <SwitcherItem
                      key={row.value}
                      row={row}
                      active={row.value === world}
                      onSelect={() => selectScope(row.value)}
                    />
                  ))}
                </div>
              </React.Fragment>
            ))}
        </div>
      )}
    </div>
  )
}
