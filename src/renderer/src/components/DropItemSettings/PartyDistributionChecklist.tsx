import React, { useEffect, useState } from 'react'
import { Check, Copy } from 'lucide-react'
import type { DropPartyDistribution } from '@shared/types'
import { getReceivedShare } from '@shared/dropDistributions'
import { cx } from '../../design-system'
import { formatMeso } from '../../utils/incomeCalculator'
import { formatSharePercent, resolveDistributionRatios } from '../../utils/partyDrops'
import { tradeReceivedAmount } from '../../utils/partySplit'

interface PartyDistributionChecklistProps {
  distributions: readonly DropPartyDistribution[]
  tradeSendAmount?: number
  partySize?: number
  salePrice?: number
  feeRate?: number
  myShare?: number
  onToggleMember: (memberName: string) => void
  onToggleAll: (settled: boolean) => void
}

/**
 * 파티 드롭의 파티원별 분배금 정산 체크리스트.
 * 드롭 내역 행과 보스 파티 카드에서 공용으로 사용한다.
 */
export default function PartyDistributionChecklist({
  distributions,
  tradeSendAmount = 0,
  partySize,
  salePrice,
  feeRate,
  myShare,
  onToggleMember,
  onToggleAll
}: PartyDistributionChecklistProps): React.JSX.Element {
  const [copiedMember, setCopiedMember] = useState<string | null>(null)

  useEffect(() => {
    if (!copiedMember) return
    const timer = setTimeout(() => setCopiedMember(null), 1500)
    return () => clearTimeout(timer)
  }, [copiedMember])

  if (distributions.length === 0) return <></>

  const received = getReceivedShare(distributions)
  if (received) {
    const amount = tradeReceivedAmount(received.sendAmount ?? 0)
    return (
      <div className="flex flex-wrap items-center gap-2 border-t border-gray-100 bg-gray-50/70 px-3 py-2.5 dark:border-gray-700/70 dark:bg-gray-900/40">
        <span className="text-[11px] font-semibold text-gray-600 dark:text-gray-300">
          분배 수령
        </span>
        <button
          type="button"
          onClick={() => onToggleMember(received.memberName)}
          aria-pressed={received.settled}
          className={cx(
            'inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium transition',
            received.settled
              ? 'border-emerald-200 bg-emerald-50 text-emerald-700 line-through dark:border-emerald-800/60 dark:bg-emerald-950/30 dark:text-emerald-300'
              : 'border-gray-200 bg-white text-gray-700 hover:border-amber-300 hover:bg-amber-50/50 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-200 dark:hover:border-amber-600/60'
          )}
        >
          <span
            className={cx(
              'flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded border text-[10px]',
              received.settled
                ? 'border-emerald-500 bg-emerald-500 text-white'
                : 'border-gray-300 dark:border-gray-600'
            )}
          >
            {received.settled && <Check size={10} />}
          </span>
          <span>{received.memberName}</span>
          {amount > 0 && <span className="font-semibold tabular-nums">{formatMeso(amount)}</span>}
        </button>
        {amount > 0 && (
          <span className="text-[11px] font-semibold text-blue-700 tabular-nums dark:text-blue-300">
            1:1 교환액 {(received.sendAmount ?? 0).toLocaleString()}
          </span>
        )}
        {received.shareRatio !== undefined && (
          <span className="text-[11px] font-semibold text-emerald-700 tabular-nums dark:text-emerald-300">
            내 몫 {formatSharePercent(received.shareRatio)}
          </span>
        )}
      </div>
    )
  }

  const settledCount = distributions.filter((item) => item.settled).length
  const allSettled = settledCount === distributions.length
  const hasAnyPerMemberSend = distributions.some((item) => item.sendAmount !== undefined)
  const ratios = resolveDistributionRatios({
    distributions,
    partySize,
    salePrice,
    feeRate,
    myShare
  })

  function copyMemberAmount(memberName: string, amount: number): void {
    if (amount <= 0) return
    void navigator.clipboard
      ?.writeText(String(amount))
      .then(() => setCopiedMember(memberName))
      .catch(() => {})
  }

  return (
    <div className="space-y-2 border-t border-gray-100 bg-gray-50/70 px-3 py-2.5 dark:border-gray-700/70 dark:bg-gray-900/40">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5 text-[11px] tabular-nums">
          <span className="font-semibold text-gray-600 dark:text-gray-300">
            분배 정산 ({settledCount}/{distributions.length})
          </span>
          {ratios.sellerRatio !== undefined && (
            <span className="font-semibold text-emerald-700 dark:text-emerald-300">
              · 내 몫 {formatSharePercent(ratios.sellerRatio)}
            </span>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => onToggleAll(!allSettled)}
            className="rounded-lg border border-gray-200 bg-white px-2 py-0.5 text-[11px] font-medium text-gray-600 transition hover:bg-gray-100 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-300 dark:hover:bg-gray-700"
          >
            {allSettled ? '모두 해제' : '모두 완료'}
          </button>
        </div>
      </div>

      <div className="flex flex-wrap gap-1.5">
        {distributions.map((dist, index) => {
          const isCustomWeight = dist.shareWeight !== undefined
          const memberRatio = ratios.memberRatios[index]
          const ratioLabel = memberRatio !== undefined ? formatSharePercent(memberRatio) : null
          const memberSend =
            dist.sendAmount !== undefined
              ? dist.sendAmount
              : !hasAnyPerMemberSend
                ? tradeSendAmount
                : 0
          const hasPerMemberCopy = memberSend > 0
          const memberContent = (
            <>
              <span
                className={cx(
                  'flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded border text-[10px]',
                  dist.settled
                    ? 'border-emerald-500 bg-emerald-500 text-white'
                    : 'border-gray-300 dark:border-gray-600'
                )}
              >
                {dist.settled && <Check size={10} />}
              </span>
              <span>{dist.memberName}</span>
              {ratioLabel && (
                <span
                  className={cx(
                    'rounded px-1 py-0.5 text-[10px] leading-none font-semibold tabular-nums no-underline',
                    isCustomWeight
                      ? 'bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300'
                      : 'bg-slate-500/10 text-slate-600 dark:bg-slate-400/15 dark:text-slate-300'
                  )}
                >
                  {ratioLabel}
                </span>
              )}
            </>
          )

          if (hasPerMemberCopy) {
            const isCopied = copiedMember === dist.memberName
            return (
              <div
                key={dist.memberName}
                className={cx(
                  'inline-flex items-center overflow-hidden rounded-lg border text-xs font-medium transition',
                  dist.settled
                    ? 'border-emerald-200 bg-emerald-50 dark:border-emerald-800/60 dark:bg-emerald-950/30'
                    : 'border-gray-200 bg-white dark:border-gray-700 dark:bg-gray-800'
                )}
              >
                <button
                  type="button"
                  onClick={() => onToggleMember(dist.memberName)}
                  aria-pressed={dist.settled}
                  className={cx(
                    'inline-flex items-center gap-1.5 px-2.5 py-1 transition',
                    dist.settled
                      ? 'text-emerald-700 line-through dark:text-emerald-300'
                      : 'text-gray-700 hover:bg-amber-50/50 dark:text-gray-200 dark:hover:bg-gray-700/60'
                  )}
                >
                  {memberContent}
                </button>
                <button
                  type="button"
                  onClick={() => copyMemberAmount(dist.memberName, memberSend)}
                  title={`${dist.memberName} 1:1 교환액 ${memberSend.toLocaleString()} 메소 복사`}
                  className="inline-flex items-center gap-1 border-l border-gray-200 px-2 py-1 text-[11px] font-semibold text-blue-700 tabular-nums transition hover:bg-blue-50 dark:border-gray-700 dark:text-blue-300 dark:hover:bg-blue-900/40"
                >
                  {isCopied ? <Check size={10} className="text-emerald-500" /> : <Copy size={10} />}
                  <span>{isCopied ? '복사됨' : formatMeso(memberSend)}</span>
                </button>
              </div>
            )
          }

          return (
            <button
              key={dist.memberName}
              type="button"
              onClick={() => onToggleMember(dist.memberName)}
              aria-pressed={dist.settled}
              className={cx(
                'inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium transition',
                dist.settled
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-700 line-through dark:border-emerald-800/60 dark:bg-emerald-950/30 dark:text-emerald-300'
                  : 'border-gray-200 bg-white text-gray-700 hover:border-amber-300 hover:bg-amber-50/50 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-200 dark:hover:border-amber-600/60'
              )}
            >
              {memberContent}
            </button>
          )
        })}
      </div>
    </div>
  )
}
