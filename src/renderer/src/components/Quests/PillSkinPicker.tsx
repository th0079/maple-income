import React, { useState } from 'react'
import { CheckCircle2, Lock, Sparkles } from 'lucide-react'
import { useShallow } from 'zustand/react/shallow'
import {
  PILL_SKINS,
  isPillSkinUnlocked,
  nextPillSkin,
  resolveActivePillSkin,
  type PillSkinDefinition,
  type PillSkinRequirement
} from '@shared/profileSkins'
import { pillSkinProgressOf } from '@shared/attendance'
import { useProgressStore } from '../../stores/progressStore'
import { cx } from '../../design-system'
import { pillSkinClassName, pillSkinTone } from '../Dashboard/pillSkins'
import { userErrorMessage } from '../../utils/ipcErrorMessage'

/** 보상 갈래별 묶음 (기본 배경은 업적 묶음 맨 앞) */
const SKIN_GROUPS: { kind: PillSkinRequirement['kind']; title: string }[] = [
  { kind: 'achievements', title: '업적 보상' },
  { kind: 'level', title: '계정 레벨 보상' }
]

/** 배경 하나 — 작은 알약 미리보기와 설명, 사용 중·고르기·잠김(현재 / 조건) */
function SkinOption({
  skin,
  level,
  current,
  unlocked,
  selected,
  automatic,
  onChoose
}: {
  skin: PillSkinDefinition
  /** 미리보기에 적을 지금 계정 레벨 */
  level: number
  /** 이 배경 갈래의 지금 값 (업적 수 또는 레벨) */
  current: number
  unlocked: boolean
  selected: boolean
  automatic: boolean
  onChoose: () => void
}): React.JSX.Element {
  const isLevel = skin.requirement.kind === 'level'
  return (
    <button
      type="button"
      data-pill-skin-option={skin.id}
      data-unlocked={unlocked}
      aria-pressed={selected}
      disabled={!unlocked}
      onClick={onChoose}
      className={cx(
        'rounded-xl border p-2.5 text-left transition',
        selected
          ? 'border-amber-400 ring-1 ring-amber-400 dark:border-amber-500/70 dark:ring-amber-500/70'
          : 'border-gray-200 dark:border-gray-700',
        unlocked
          ? 'cursor-pointer hover:border-amber-300 dark:hover:border-amber-600'
          : 'cursor-not-allowed'
      )}
    >
      {/* 미리보기: 대시보드 알약을 작게 (보상 배경은 글자색도 배경 밝기를 따른다) */}
      <div
        data-pill-tone={pillSkinTone(skin.id) ?? undefined}
        className={cx(
          'relative flex h-10 items-center gap-2 rounded-full pr-3',
          pillSkinClassName(skin.id),
          !unlocked && 'pill-skin-paused'
        )}
      >
        {/* 잠긴 배경: 어두운 막 + 가운데 자물쇠 */}
        {!unlocked && (
          <span
            data-pill-skin-locked
            className="absolute inset-0 z-10 flex items-center justify-center rounded-full bg-slate-900/45 dark:bg-black/55"
          >
            <span className="flex h-7 w-7 items-center justify-center rounded-full bg-white/90 text-slate-700 shadow-md ring-1 ring-black/10 dark:bg-slate-800/90 dark:text-slate-200 dark:ring-white/10">
              <Lock size={14} strokeWidth={2.5} />
            </span>
          </span>
        )}
        <span className="ml-1 h-7 w-7 shrink-0 rounded-full bg-gradient-to-br from-slate-300 to-slate-400 dark:from-slate-600 dark:to-slate-700" />
        <span
          data-pill-text="strong"
          className="min-w-0 flex-1 truncate text-xs font-bold text-gray-900 dark:text-slate-100"
        >
          {skin.name}
        </span>
        <span
          data-pill-text="strong"
          className="shrink-0 text-[11px] font-extrabold text-gray-700 tabular-nums dark:text-slate-200"
        >
          Lv.{level}
        </span>
      </div>
      <div className="mt-1.5 flex items-center justify-between gap-2 px-0.5">
        <span className="truncate text-[11px] text-gray-500 dark:text-gray-400">
          {skin.description}
        </span>
        {selected ? (
          <span className="flex shrink-0 items-center gap-0.5 text-[10px] font-semibold text-amber-600 dark:text-amber-400">
            <CheckCircle2 size={11} />
            {automatic ? '사용 중 (자동)' : '사용 중'}
          </span>
        ) : unlocked ? (
          <span className="flex shrink-0 items-center gap-0.5 text-[10px] text-gray-400 dark:text-gray-500">
            <Sparkles size={10} />
            고르기
          </span>
        ) : (
          <span className="flex shrink-0 items-center gap-0.5 text-[10px] text-gray-400 tabular-nums dark:text-gray-500">
            <Lock size={10} />
            {isLevel
              ? `Lv.${current} / ${skin.requirement.value}`
              : `업적 ${current} / ${skin.requirement.value}`}
          </span>
        )}
      </div>
    </button>
  )
}

/**
 * 설정 > 퀘스트 탭의 프로필 배경 고르기 (업적·계정 레벨 보상). 잠긴 배경도 미리 보이고 조건을 적는다.
 * 고르지 않으면(자동) 열린 배경 중 가장 높은 등급이 대시보드 알약에 쓰인다
 */
export default function PillSkinPicker(): React.JSX.Element {
  const { progress, setPillSkin } = useProgressStore(
    useShallow((state) => ({ progress: state.progress, setPillSkin: state.setPillSkin }))
  )
  const [error, setError] = useState('')
  const skinProgress = pillSkinProgressOf(progress)
  const { achievements: count, level } = skinProgress
  const active = resolveActivePillSkin(progress.selectedPillSkinId, skinProgress)
  const automatic = progress.selectedPillSkinId === ''

  const choose = async (skinId: string): Promise<void> => {
    setError('')
    try {
      await setPillSkin(skinId)
    } catch (err) {
      setError(userErrorMessage(err, '배경을 바꾸지 못했습니다.'))
    }
  }

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-gray-500 dark:text-gray-400">
          달성한 업적{' '}
          <span className="font-semibold text-amber-600 tabular-nums dark:text-amber-400">
            {count}개
          </span>{' '}
          · 계정 레벨{' '}
          <span className="font-semibold text-yellow-600 tabular-nums dark:text-yellow-400">
            Lv.{level}
          </span>
        </p>
        <button
          type="button"
          disabled={automatic}
          onClick={() => void choose('')}
          className="rounded-lg border border-gray-200 px-2.5 py-1 text-[11px] font-semibold text-gray-600 transition hover:bg-gray-50 disabled:cursor-default disabled:opacity-50 dark:border-gray-700 dark:text-gray-300 dark:hover:bg-gray-700"
          title="열린 배경 중 가장 높은 등급을 자동으로 씁니다 (새 배경이 열리면 바로 바뀝니다)"
        >
          {automatic ? '자동 (가장 높은 등급)' : '자동으로 되돌리기'}
        </button>
      </div>
      <div className="space-y-4">
        {SKIN_GROUPS.map(({ kind, title }) => {
          const skins = PILL_SKINS.filter((skin) => skin.requirement.kind === kind)
          const current = kind === 'level' ? level : count
          const next = nextPillSkin(kind, current)
          const nextText = !next
            ? '모두 열었습니다'
            : kind === 'level'
              ? `다음 ${next.name}: Lv.${next.requirement.value}`
              : `다음 ${next.name}까지 ${next.requirement.value - current}개`
          return (
            <div key={kind} data-pill-skin-group={kind}>
              <h4 className="mb-2 flex flex-wrap items-center gap-2 text-xs font-semibold text-gray-600 dark:text-gray-300">
                {title}
                <span className="font-medium text-gray-400 dark:text-gray-500">{nextText}</span>
              </h4>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {skins.map((skin) => (
                  <SkinOption
                    key={skin.id}
                    skin={skin}
                    level={level}
                    current={current}
                    unlocked={isPillSkinUnlocked(skin.id, skinProgress)}
                    selected={skin.id === active.id}
                    automatic={automatic}
                    onChoose={() => void choose(skin.id)}
                  />
                ))}
              </div>
            </div>
          )
        })}
      </div>
      {error && <p className="mt-2 text-[11px] text-rose-500 dark:text-rose-400">{error}</p>}
    </div>
  )
}
