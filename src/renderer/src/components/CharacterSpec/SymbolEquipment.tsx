import React from 'react'
import { formatMeso } from '../../utils/incomeCalculator'
import type { SymbolEquipmentResponse, SymbolEquipment as SymbolEquipmentItem } from '@shared/types'
import { getBossImageUrl } from '../../registries/boss'
import {
  authenticSpectrumEffects,
  calcSymbolNextLevelMeso,
  calcSymbolRangeMeso,
  getSymbolMaxLevel,
  getSymbolReachableLevel,
  getSymbolRequiredGrowth,
  isArcaneSymbolName,
  isAuthenticSymbolName,
  isGrandAuthenticSymbolName,
  isPrimeAuthenticSymbolName,
  symbolRegionName
} from '../../utils/symbolUpgradeCost'

interface Props {
  data: SymbolEquipmentResponse | null
}

const AUTHENTIC_BOSS_LIST: [string, string[]][] = [
  ['세르니움', ['선택받은 세렌']],
  ['아르크스', ['감시자 칼로스']],
  ['오디움', ['최초의 대적자']],
  ['도원경', ['카링']],
  ['아르테리아', ['찬란한 흉성', '벨로나']],
  ['카르시온', ['림보']],
  ['탈라하트', ['발드릭스']],
  ['기어드락', ['유피테르']]
]

function getBossNames(symbolName: string): string[] {
  return AUTHENTIC_BOSS_LIST.find(([key]) => symbolName.includes(key))?.[1] ?? []
}

function isGrandAuthentic(symbol: SymbolEquipmentItem): boolean {
  return isGrandAuthenticSymbolName(symbol.symbol_name)
}

/** 심볼을 from → to 레벨로 올리는 정가 메소 (비용표가 있는 아케인·어센틱 심볼만, 나머지는 0) */
function symbolRangeCost(symbol: SymbolEquipmentItem, from: number, to: number): number {
  const name = symbol.symbol_name
  return isAuthenticSymbolName(name) || isArcaneSymbolName(name)
    ? calcSymbolRangeMeso(name, from, to)
    : 0
}

const CARD_CLASS =
  'rounded-2xl border border-gray-200 bg-white shadow-sm dark:border-gray-700 dark:bg-gray-800'

function SymbolCard({ symbol }: { symbol: SymbolEquipmentItem }): React.JSX.Element {
  const isAuthentic = isAuthenticSymbolName(symbol.symbol_name)
  const maxLevel = getSymbolMaxLevel(symbol.symbol_name)
  const level = symbol.symbol_level
  const growth = symbol.symbol_growth_count
  const isMax = level >= maxLevel
  const isGrand = isGrandAuthentic(symbol)
  const isPrime = isPrimeAuthenticSymbolName(symbol.symbol_name)

  const required =
    symbol.symbol_require_growth_count > 0
      ? symbol.symbol_require_growth_count
      : getSymbolRequiredGrowth(level, symbol.symbol_name)
  const ratio = required > 0 ? Math.min(growth / required, 1) : isPrime ? 0 : 1
  const canGrow = !isMax && required > 0 && growth >= required
  const reachableLevel = getSymbolReachableLevel(symbol.symbol_name, level, growth)
  const canReachMax = !isMax && reachableLevel >= maxLevel

  const levelColor = isAuthentic
    ? 'text-amber-600 dark:text-amber-400'
    : 'text-violet-600 dark:text-violet-400'
  const barColor = isAuthentic ? 'bg-amber-400' : 'bg-violet-400'

  const bossNames = getBossNames(symbol.symbol_name)
  const spentMeso = symbolRangeCost(symbol, 1, level)
  const reachableMeso = symbolRangeCost(symbol, level, reachableLevel)
  // 한 레벨만 올릴 수 있으면 달성 가능 금액과 같아 따로 적지 않는다
  const nextLevelMeso =
    reachableMeso > 0 && reachableLevel > level + 1
      ? calcSymbolNextLevelMeso(level, symbol.symbol_name)
      : 0

  const dropRate = symbol.symbol_drop_rate?.replace('%', '') ?? ''
  const mesoRate = symbol.symbol_meso_rate?.replace('%', '') ?? ''
  const expRate = symbol.symbol_exp_rate?.replace('%', '') ?? ''

  const effects = [
    Number(symbol.symbol_str) ? `STR +${Number(symbol.symbol_str).toLocaleString()}` : null,
    Number(symbol.symbol_dex) ? `DEX +${Number(symbol.symbol_dex).toLocaleString()}` : null,
    Number(symbol.symbol_int) ? `INT +${Number(symbol.symbol_int).toLocaleString()}` : null,
    Number(symbol.symbol_luk) ? `LUK +${Number(symbol.symbol_luk).toLocaleString()}` : null,
    Number(symbol.symbol_hp) ? `HP +${Number(symbol.symbol_hp).toLocaleString()}` : null,
    level >= 11 && isAuthentic && !isPrime ? '경험치 +10%' : null,
    isGrand && expRate !== '' && expRate !== '0' ? `경험치 +${expRate}%` : null,
    isGrand && dropRate !== '' && dropRate !== '0' ? `드롭률 +${dropRate}%` : null,
    isGrand && mesoRate !== '' && mesoRate !== '0' ? `메소 획득량 +${mesoRate}%` : null
  ].filter(Boolean) as string[]
  const spectrumEffects = authenticSpectrumEffects([symbol])

  return (
    <div
      title={symbol.symbol_name}
      className="rounded-xl border border-gray-100 bg-gray-50/70 px-3 py-2.5 dark:border-gray-700/70 dark:bg-gray-900/40"
    >
      <div className="flex items-center gap-3">
        {symbol.symbol_icon ? (
          <img
            src={symbol.symbol_icon}
            className="h-9 w-9 object-contain"
            alt={symbol.symbol_name}
          />
        ) : (
          <div className="flex h-9 w-9 items-center justify-center text-lg text-gray-400">
            {isAuthentic ? '☀' : '◆'}
          </div>
        )}
        <div className="min-w-0 flex-1">
          <p className="truncate text-[13px] font-semibold text-slate-800 dark:text-gray-100">
            {symbolRegionName(symbol.symbol_name)}
          </p>
          <p className="flex items-center gap-1.5 text-xs">
            <span className={`font-bold tabular-nums ${levelColor}`}>Lv.{level}</span>
            {isMax ? <span className="font-bold text-amber-500">MAX</span> : null}
            {isGrand ? (
              <span className="rounded bg-yellow-100 px-1 text-[10px] font-bold text-yellow-700 dark:bg-yellow-500/20 dark:text-yellow-300">
                GRAND
              </span>
            ) : null}
            {isPrime ? (
              <span className="rounded bg-rose-100 px-1 text-[10px] font-bold text-rose-700 dark:bg-rose-500/20 dark:text-rose-300">
                PRIME
              </span>
            ) : null}
          </p>
        </div>
        <div className="shrink-0 text-right text-[11px] text-gray-400 dark:text-gray-500">
          {symbol.symbol_force ? (
            <p>
              포스
              <span className="ml-1 text-[13px] font-bold text-slate-700 tabular-nums dark:text-gray-200">
                {symbol.symbol_force}
              </span>
            </p>
          ) : null}
          {spentMeso > 0 ? (
            <p>
              세금
              <span className="ml-1 font-semibold text-slate-600 tabular-nums dark:text-gray-300">
                {formatMeso(spentMeso)}
              </span>
            </p>
          ) : null}
        </div>
      </div>

      {effects.length > 0 ? (
        <p className="mt-1.5 text-[11px] text-gray-500 dark:text-gray-400">{effects.join(' · ')}</p>
      ) : null}
      {spectrumEffects.length > 0 ? (
        <div className="mt-2 rounded-lg border border-rose-100 bg-rose-50/60 px-2.5 py-1.5 text-[11px] dark:border-rose-500/20 dark:bg-rose-500/10">
          <p className="mb-0.5 font-bold text-rose-600 dark:text-rose-400">어센틱 스펙트럼</p>
          <dl className="divide-y divide-rose-100 dark:divide-rose-500/15">
            {spectrumEffects.map((effect) => (
              <div key={effect.name} className="flex items-center justify-between gap-2 py-0.5">
                <dt className="text-gray-500 dark:text-gray-400">{effect.name}</dt>
                <dd className="font-semibold text-slate-700 tabular-nums dark:text-gray-200">
                  {effect.value}
                </dd>
              </div>
            ))}
          </dl>
        </div>
      ) : null}
      {level >= 11 && isAuthentic && !isPrime && bossNames.length > 0 ? (
        <p className="mt-0.5 truncate text-[11px] text-amber-600 dark:text-amber-400">
          {bossNames.join(', ')} 데미지 +20%
        </p>
      ) : null}

      {!isMax ? (
        <div className="mt-2">
          <div className="mb-1 flex items-center justify-between text-[11px] text-gray-400">
            <span className="tabular-nums">
              {growth.toLocaleString()}
              {required > 0 ? ` / ${required.toLocaleString()}` : null}
            </span>
            {canReachMax ? (
              <span className="font-bold text-emerald-600 dark:text-emerald-400">만렙 가능</span>
            ) : canGrow ? (
              <span className="font-bold text-blue-500">성장 가능</span>
            ) : null}
          </div>
          <div className="h-1 overflow-hidden rounded-full bg-gray-200 dark:bg-gray-700">
            <div
              className={`h-full rounded-full ${barColor}`}
              style={{ width: `${Math.min(ratio * 100, 100)}%` }}
            />
          </div>
          {reachableMeso > 0 ? (
            <div className="mt-1 flex flex-wrap justify-between gap-x-2 text-[11px] text-gray-400 dark:text-gray-500">
              {nextLevelMeso > 0 ? (
                <span>
                  다음 레벨{' '}
                  <span className="font-semibold text-yellow-600 tabular-nums dark:text-yellow-400">
                    {formatMeso(nextLevelMeso)}
                  </span>
                </span>
              ) : null}
              <span className="ml-auto">
                Lv.{reachableLevel}까지{' '}
                <span className="font-semibold text-yellow-600 tabular-nums dark:text-yellow-400">
                  {formatMeso(reachableMeso)}
                </span>
              </span>
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  )
}

function SymbolGroup({
  title,
  dot,
  symbols
}: {
  title: string
  dot: string
  symbols: SymbolEquipmentItem[]
}): React.JSX.Element | null {
  if (symbols.length === 0) return null
  return (
    <section>
      <p className="mb-2 flex items-center gap-1.5 text-xs font-bold text-slate-700 dark:text-slate-200">
        <span className={`h-1.5 w-1.5 rounded-full ${dot}`} />
        {title}
        <span className="font-normal text-gray-400">{symbols.length}</span>
      </p>
      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {symbols.map((symbol, index) => (
          <SymbolCard key={`${symbol.symbol_name}-${index}`} symbol={symbol} />
        ))}
      </div>
    </section>
  )
}

export default function SymbolEquipment({ data }: Props): React.JSX.Element {
  if (!data || (data.symbol?.length ?? 0) === 0) {
    return (
      <div className="rounded-2xl bg-white p-8 text-center text-gray-400 dark:bg-gray-800">
        <p className="text-sm">심볼 데이터가 없습니다.</p>
      </div>
    )
  }

  const arcane = data.symbol.filter((s) => isArcaneSymbolName(s.symbol_name))
  const prime = data.symbol.filter((s) => isPrimeAuthenticSymbolName(s.symbol_name))
  const authentic = data.symbol.filter(
    (s) => isAuthenticSymbolName(s.symbol_name) && !isPrimeAuthenticSymbolName(s.symbol_name)
  )
  const others = data.symbol.filter(
    (s) => !isArcaneSymbolName(s.symbol_name) && !isAuthenticSymbolName(s.symbol_name)
  )

  const arcaneForce = arcane.reduce((sum, s) => sum + (Number(s.symbol_force) || 0), 0)
  // 프라임 어센틱심볼의 포스도 같은 어센틱포스다 (최종 능력치의 어센틱포스에 포함)
  const authenticForce = [...authentic, ...prime].reduce(
    (sum, s) => sum + (Number(s.symbol_force) || 0),
    0
  )

  const totalCost = data.symbol.reduce((sum, s) => sum + symbolRangeCost(s, 1, s.symbol_level), 0)

  const totalStr = data.symbol.reduce((sum, s) => sum + (Number(s.symbol_str) || 0), 0)
  const totalDex = data.symbol.reduce((sum, s) => sum + (Number(s.symbol_dex) || 0), 0)
  const totalInt = data.symbol.reduce((sum, s) => sum + (Number(s.symbol_int) || 0), 0)
  const totalLuk = data.symbol.reduce((sum, s) => sum + (Number(s.symbol_luk) || 0), 0)
  const totalHp = data.symbol.reduce((sum, s) => sum + (Number(s.symbol_hp) || 0), 0)
  const grandExp = data.symbol.reduce(
    (sum, s) => sum + (Number(s.symbol_exp_rate?.replace('%', '')) || 0),
    0
  )
  const grandDrop = data.symbol.reduce(
    (sum, s) => sum + (Number(s.symbol_drop_rate?.replace('%', '')) || 0),
    0
  )
  const grandMeso = data.symbol.reduce(
    (sum, s) => sum + (Number(s.symbol_meso_rate?.replace('%', '')) || 0),
    0
  )
  const maxAuthentics = authentic.filter((s) => getSymbolMaxLevel(s.symbol_name) <= s.symbol_level)
  const combinedExp = grandExp + maxAuthentics.length * 10

  const bossDamageByBoss = maxAuthentics.reduce<Record<string, number>>((acc, symbol) => {
    const bossNames = getBossNames(symbol.symbol_name)
    for (const name of bossNames) {
      acc[name] = (acc[name] ?? 0) + 20
    }
    return acc
  }, {})
  const bossTargets = Object.keys(bossDamageByBoss)
  const spectrumTotals = authenticSpectrumEffects(data.symbol)

  const effectBadges = [
    totalStr > 0 ? `STR +${totalStr.toLocaleString()}` : null,
    totalDex > 0 ? `DEX +${totalDex.toLocaleString()}` : null,
    totalInt > 0 ? `INT +${totalInt.toLocaleString()}` : null,
    totalLuk > 0 ? `LUK +${totalLuk.toLocaleString()}` : null,
    totalHp > 0 ? `HP +${totalHp.toLocaleString()}` : null,
    grandDrop > 0 ? `드롭률 +${grandDrop}%` : null,
    grandMeso > 0 ? `메소 획득량 +${grandMeso}%` : null,
    combinedExp > 0 ? `경험치 +${combinedExp}%` : null
  ].filter(Boolean) as string[]

  return (
    <div className="space-y-4">
      <div className={`${CARD_CLASS} grid gap-4 px-5 py-4 md:grid-cols-[auto_1fr_1fr]`}>
        <div className="flex gap-6 md:pr-2">
          {[
            {
              label: '아케인포스',
              value: arcaneForce.toLocaleString(),
              color: 'text-violet-600 dark:text-violet-400'
            },
            {
              label: '어센틱포스',
              value: authenticForce.toLocaleString(),
              color: 'text-amber-600 dark:text-amber-400'
            },
            {
              label: '납부한 심볼 세금',
              value: formatMeso(totalCost),
              color: 'text-slate-900 dark:text-white'
            }
          ].map((force) => (
            <div key={force.label}>
              <p className="text-[11px] font-medium whitespace-nowrap text-gray-400 dark:text-gray-500">
                {force.label}
              </p>
              <p
                className={`mt-0.5 text-xl font-bold whitespace-nowrap tabular-nums ${force.color}`}
              >
                {force.value}
              </p>
            </div>
          ))}
        </div>
        <div className="md:border-l md:border-gray-100 md:pl-4 md:dark:border-gray-700">
          <p className="mb-1 text-[11px] font-medium text-gray-400 dark:text-gray-500">심볼 효과</p>
          {effectBadges.length > 0 ? (
            <p className="flex flex-wrap gap-x-2 text-[13px] leading-relaxed font-semibold text-slate-700 dark:text-gray-200">
              {/* 효과 하나는 줄바꿈하지 않아 효과와 효과 사이에서만 줄이 바뀐다 */}
              {effectBadges.map((effect, index) => (
                <span key={effect} className="whitespace-nowrap">
                  {index > 0 ? (
                    <span className="mr-2 text-gray-300 dark:text-gray-600">·</span>
                  ) : null}
                  {effect}
                </span>
              ))}
            </p>
          ) : (
            <p className="text-[13px] text-gray-400">-</p>
          )}
        </div>
        <div className="md:border-l md:border-gray-100 md:pl-4 md:dark:border-gray-700">
          <p className="mb-1 text-[11px] font-medium text-gray-400 dark:text-gray-500">
            보스 데미지 +20% · {bossTargets.length}종
          </p>
          {bossTargets.length > 0 ? (
            <div className="flex flex-wrap gap-1.5">
              {bossTargets.map((bossName) =>
                getBossImageUrl(bossName) ? (
                  <img
                    key={bossName}
                    src={getBossImageUrl(bossName)}
                    alt={bossName}
                    title={bossName}
                    className="h-7 w-7 rounded-full object-cover ring-1 ring-gray-200 dark:ring-gray-700"
                  />
                ) : (
                  <span
                    key={bossName}
                    className="rounded-full bg-gray-100 px-2 py-0.5 text-[11px] text-gray-600 dark:bg-gray-700 dark:text-gray-300"
                  >
                    {bossName}
                  </span>
                )
              )}
            </div>
          ) : (
            <p className="text-[13px] text-gray-400">-</p>
          )}
        </div>
        {spectrumTotals.length > 0 ? (
          <div className="border-t border-gray-100 pt-3 md:col-span-3 dark:border-gray-700">
            <p className="mb-1.5 text-[11px] font-bold text-rose-600 dark:text-rose-400">
              어센틱 스펙트럼
            </p>
            <dl className="grid grid-cols-3 gap-x-4 gap-y-2 md:grid-cols-6">
              {spectrumTotals.map((effect) => (
                <div key={effect.name}>
                  <dt className="text-[11px] font-medium whitespace-nowrap text-gray-400 dark:text-gray-500">
                    {effect.name}
                  </dt>
                  <dd className="text-[15px] font-bold text-slate-700 tabular-nums dark:text-gray-200">
                    {effect.value}
                  </dd>
                </div>
              ))}
            </dl>
          </div>
        ) : null}
      </div>

      <div className={`${CARD_CLASS} space-y-4 p-5`}>
        <SymbolGroup title="아케인심볼" dot="bg-violet-500" symbols={arcane} />
        <SymbolGroup title="어센틱심볼" dot="bg-amber-500" symbols={authentic} />
        <SymbolGroup title="프라임 어센틱심볼" dot="bg-rose-500" symbols={prime} />
        <SymbolGroup title="기타" dot="bg-slate-400" symbols={others} />
      </div>
    </div>
  )
}
