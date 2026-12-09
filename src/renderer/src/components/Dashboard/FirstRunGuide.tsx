import { Check, KeyRound, Settings, UserPlus, X, type LucideIcon } from 'lucide-react'
import { IconButton, cx } from '../../design-system'
import type { FirstRunStep, FirstRunStepId } from './firstRunSteps'

const STEP_META: Record<FirstRunStepId, { label: string; icon: LucideIcon }> = {
  apiKey: { label: 'API 키 입력', icon: KeyRound },
  character: { label: '캐릭터 등록', icon: UserPlus },
  boss: { label: '보스 설정', icon: Settings }
}

/** 대시보드 시작 안내 — 단계 칸을 누르면 그 단계 화면을 연다. 첫 번째로 남은 단계를 파랗게 강조한다 */
export default function FirstRunGuide({
  steps,
  onSelect,
  onDismiss
}: {
  steps: FirstRunStep[]
  onSelect: (id: FirstRunStepId) => void
  onDismiss: () => void
}): React.JSX.Element {
  const doneCount = steps.filter((step) => step.done).length
  const currentId = steps.find((step) => !step.done)?.id
  return (
    <section
      data-first-run-guide
      className="rounded-2xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 p-4 shadow-2xs"
    >
      <div className="mb-3 flex items-center gap-2">
        <h2 className="text-sm font-semibold text-gray-900 dark:text-gray-100">시작하기</h2>
        <span className="text-xs font-semibold text-gray-400 dark:text-gray-500">
          {doneCount}/{steps.length}
        </span>
        <IconButton
          icon={X}
          tone="muted"
          size="xs"
          aria-label="시작하기 닫기"
          onClick={onDismiss}
          className="ml-auto"
        />
      </div>
      <ol className="grid grid-cols-3 gap-2">
        {steps.map((step, index) => {
          const { label, icon: Icon } = STEP_META[step.id]
          const current = step.id === currentId && step.available
          return (
            <li key={step.id}>
              <button
                type="button"
                onClick={() => onSelect(step.id)}
                disabled={step.done || !step.available}
                aria-current={current ? 'step' : undefined}
                className={cx(
                  'flex w-full items-center gap-2.5 rounded-xl border px-3 py-2.5 text-left text-sm font-semibold transition',
                  step.done
                    ? 'border-emerald-200 dark:border-emerald-800/60 bg-emerald-50 dark:bg-emerald-900/20 text-emerald-700 dark:text-emerald-300'
                    : current
                      ? 'cursor-pointer border-blue-300 dark:border-blue-700 bg-blue-50 dark:bg-blue-900/20 text-blue-700 dark:text-blue-300 hover:bg-blue-100 dark:hover:bg-blue-900/40'
                      : step.available
                        ? 'cursor-pointer border-gray-200 dark:border-gray-700 text-gray-700 dark:text-gray-200 hover:border-blue-300 dark:hover:border-blue-700'
                        : 'cursor-not-allowed border-gray-200 dark:border-gray-700 text-gray-400 dark:text-gray-500 opacity-60'
                )}
              >
                <span
                  className={cx(
                    'flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold',
                    step.done
                      ? 'bg-emerald-500 text-white'
                      : current
                        ? 'bg-blue-600 text-white'
                        : 'bg-gray-100 dark:bg-gray-700 text-gray-500 dark:text-gray-400'
                  )}
                >
                  {step.done ? <Check size={13} strokeWidth={3} /> : index + 1}
                </span>
                <Icon size={15} className="shrink-0" />
                <span className="truncate">{label}</span>
              </button>
            </li>
          )
        })}
      </ol>
    </section>
  )
}
