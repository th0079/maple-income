import React, { useMemo, useState } from 'react'
import type { ResetType } from '@shared/types'
import { isSeasonBossOver } from '@shared/bossRegistry'
import { toKstDateStr } from '@shared/kstTime'
import { FilterTabs, cx } from '../../design-system'
import { useBossMap } from '../../hooks/useBossMap'
import { bossNamesInResetType, buildBossPriceRows } from '../../utils/bossPage'
import { getBossSelectGroups } from '../../utils/bossClearTime'
import BossIconSelect, { ALL_BOSSES_ID } from '../Notes/BossIconSelect'
import { formatMeso } from '../../utils/incomeCalculator'
import { getNow } from '../../utils/resetTracker'
import { getBossMaxPartySize } from '../../registries/boss'
import BossLabel from './BossLabel'

const RESET_TABS: { value: ResetType; label: string }[] = [
  { value: 'weekly', label: '주간' },
  { value: 'monthly', label: '월간' },
  { value: 'daily', label: '일간' },
  { value: 'seasonal', label: '시즌' }
]

const PARTY_SIZES = [1, 2, 3, 4, 5, 6] as const

/** 보스 결정 가격표 — 주기별(보스를 고르면 그 보스만), 고른 인원의 1인 몫 (직접 넣은 가격·시즌 가격 반영) */
export default function BossPriceTab(): React.JSX.Element {
  const bossMap = useBossMap()
  const [resetType, setResetType] = useState<ResetType>('weekly')
  const [partySize, setPartySize] = useState(1)
  const [bossName, setBossName] = useState<string>(ALL_BOSSES_ID)
  const bossGroups = useMemo(() => getBossSelectGroups(), [])
  const namesInCycle = useMemo(() => bossNamesInResetType(resetType), [resetType])
  // 고른 보스가 이 주기에 없으면 전체로 본다 (주기를 바꿨을 때)
  const activeBossName = bossName !== ALL_BOSSES_ID && namesInCycle.has(bossName) ? bossName : null

  const today = toKstDateStr(getNow())
  const rows = useMemo(() => {
    const all = buildBossPriceRows(
      bossMap,
      resetType,
      partySize,
      activeBossName,
      getBossMaxPartySize
    ).map((row) => ({ ...row, isOver: isSeasonBossOver(row.name, today) }))
    // 지난 시즌 보스는 아래로 모은다
    return [...all.filter((row) => !row.isOver), ...all.filter((row) => row.isOver)]
  }, [bossMap, resetType, partySize, activeBossName, today])

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-gray-200 bg-white p-2.5 shadow-xs dark:border-gray-700 dark:bg-gray-800">
        <FilterTabs
          variant="solid"
          aria-label="보스 주기"
          value={resetType}
          onChange={setResetType}
          options={RESET_TABS}
        />
        <div className="flex items-center gap-1" role="group" aria-label="파티 인원">
          {PARTY_SIZES.map((size) => (
            <button
              key={size}
              type="button"
              aria-pressed={partySize === size}
              onClick={() => setPartySize(size)}
              className={cx(
                'h-8 min-w-[2.5rem] rounded-lg px-2 text-xs font-bold transition',
                partySize === size
                  ? 'bg-violet-600 text-white'
                  : 'bg-gray-100 text-gray-500 hover:bg-gray-200 dark:bg-gray-700 dark:text-gray-300 dark:hover:bg-gray-600'
              )}
            >
              {size}인
            </button>
          ))}
        </div>
        <div className="ml-auto w-full sm:w-56">
          <BossIconSelect
            groups={bossGroups}
            selectedBossName={activeBossName ?? ALL_BOSSES_ID}
            onChange={setBossName}
            allOption={{ label: '전체 보스' }}
            isDisabled={(name) => !namesInCycle.has(name)}
            size="sm"
            align="right"
            widthClassName="w-full"
          />
        </div>
      </div>

      {rows.length === 0 ? (
        <p className="py-16 text-center text-sm text-gray-500 dark:text-gray-400">
          찾는 보스가 없습니다
        </p>
      ) : (
        <div className="overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm dark:border-gray-700 dark:bg-gray-800">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-gray-100 text-xs text-gray-500 dark:border-gray-700 dark:text-gray-400">
                <th className="px-4 py-3 text-left font-semibold">보스</th>
                <th className="px-4 py-3 text-right font-semibold">결정 가격</th>
                <th className="px-4 py-3 text-right font-semibold">1인 몫 ({partySize}인)</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr
                  key={row.bossKey}
                  data-boss-price-row={row.bossKey}
                  className="border-b border-gray-100 last:border-0 dark:border-gray-700/70"
                >
                  <td className="px-4 py-2">
                    <div className="flex items-center gap-2">
                      <BossLabel name={row.name} difficulty={row.difficulty} />
                      {row.isOver && (
                        <span className="rounded bg-gray-200/80 px-1 text-[10px] font-semibold text-slate-600 dark:bg-gray-700 dark:text-slate-300">
                          지난 시즌
                        </span>
                      )}
                    </div>
                  </td>
                  <td className="px-4 py-2 text-right font-semibold text-amber-600 tabular-nums dark:text-amber-400">
                    {formatMeso(row.price)}
                  </td>
                  <td className="px-4 py-2 text-right tabular-nums text-gray-800 dark:text-gray-100">
                    {row.share === null ? (
                      <span className="text-xs text-gray-400">최대 {row.maxPartySize}인</span>
                    ) : (
                      formatMeso(row.share)
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
