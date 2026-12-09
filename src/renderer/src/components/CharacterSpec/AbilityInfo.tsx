import React, { useState } from 'react'
import type { AbilityResponse, AbilityInfo as AbilityInfoItem } from '@shared/types'

interface Props {
  data: AbilityResponse | null
}

/** 등급 색 — 줄 왼쪽 띠와 등급 배지에만 쓴다 */
const GRADE_CONFIG: Record<string, { bar: string; chip: string }> = {
  레전드리: {
    bar: 'border-l-lime-500',
    chip: 'bg-lime-100 text-lime-800 dark:bg-lime-500/20 dark:text-lime-200'
  },
  유니크: {
    bar: 'border-l-amber-400',
    chip: 'bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-200'
  },
  에픽: {
    bar: 'border-l-violet-500',
    chip: 'bg-violet-100 text-violet-800 dark:bg-violet-500/20 dark:text-violet-200'
  },
  레어: {
    bar: 'border-l-sky-500',
    chip: 'bg-sky-100 text-sky-800 dark:bg-sky-500/20 dark:text-sky-200'
  },
  노말: {
    bar: 'border-l-slate-400',
    chip: 'bg-slate-100 text-slate-700 dark:bg-slate-500/20 dark:text-slate-200'
  }
}

function getCfg(grade: string): (typeof GRADE_CONFIG)[keyof typeof GRADE_CONFIG] {
  return GRADE_CONFIG[grade] ?? GRADE_CONFIG.노말
}

function AbilityColumn({
  title,
  grade,
  infos
}: {
  title: string
  grade: string
  infos: AbilityInfoItem[]
}): React.JSX.Element {
  return (
    <section>
      <p className="mb-2 flex items-center gap-2 text-xs font-bold text-slate-700 dark:text-slate-200">
        {title}
        {grade ? (
          <span className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${getCfg(grade).chip}`}>
            {grade}
          </span>
        ) : null}
      </p>
      {infos.length > 0 ? (
        <ul className="space-y-1.5">
          {infos.map((line, index) => (
            <li
              key={`${line.ability_value}-${index}`}
              className={`rounded-lg border-l-4 bg-gray-50 px-3 py-2 text-[13px] font-semibold text-slate-800 dark:bg-gray-900/40 dark:text-gray-100 ${getCfg(line.ability_grade).bar}`}
            >
              {line.ability_value}
            </li>
          ))}
        </ul>
      ) : (
        <p className="rounded-lg border border-dashed border-gray-200 px-3 py-4 text-center text-xs text-gray-400 dark:border-gray-700">
          설정된 어빌리티 없음
        </p>
      )}
    </section>
  )
}

export default function AbilityInfo({ data }: Props): React.JSX.Element {
  const [presetTab, setPresetTab] = useState<0 | 1 | 2>(0)

  if (!data) {
    return (
      <div className="rounded-2xl border border-gray-200 bg-white p-8 text-center text-gray-400 shadow-sm dark:border-gray-700 dark:bg-gray-800">
        <p className="text-sm">어빌리티 데이터를 불러오지 못했습니다.</p>
      </div>
    )
  }

  const activePreset = (data.preset_no ?? 1) - 1
  const presets = [data.ability_preset_1, data.ability_preset_2, data.ability_preset_3]
  const selectedPreset = presets[presetTab]

  return (
    <div className="rounded-2xl border border-gray-200 bg-white shadow-sm dark:border-gray-700 dark:bg-gray-800">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-gray-100 px-5 py-3 dark:border-gray-700">
        <div className="flex items-baseline gap-2">
          <h2 className="text-base font-bold text-slate-900 dark:text-white">어빌리티</h2>
          <span className="text-xs text-gray-400 dark:text-gray-500">
            명성치{' '}
            <span className="font-semibold text-slate-700 tabular-nums dark:text-gray-200">
              {(data.remain_fame ?? 0).toLocaleString()}
            </span>
          </span>
        </div>
        <div className="inline-flex rounded-lg bg-gray-100 p-1 dark:bg-gray-900/60">
          {presets.map((_, idx) => {
            const isActive = presetTab === idx
            const isEquipped = idx === activePreset
            return (
              <button
                key={idx}
                type="button"
                onClick={() => setPresetTab(idx as 0 | 1 | 2)}
                className={`rounded-md px-2.5 py-1 text-xs font-semibold transition ${
                  isActive
                    ? 'bg-white text-slate-900 shadow-sm dark:bg-gray-700 dark:text-white'
                    : 'text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200'
                }`}
              >
                프리셋 {idx + 1}
                {isEquipped ? <span className="ml-1 text-[10px] text-emerald-500">ON</span> : null}
              </button>
            )
          })}
        </div>
      </div>
      <div className="grid gap-5 px-5 py-4 md:grid-cols-2">
        <AbilityColumn
          title="현재 어빌리티"
          grade={data.ability_grade ?? ''}
          infos={data.ability_info ?? []}
        />
        <AbilityColumn
          title={`프리셋 ${presetTab + 1}`}
          grade={selectedPreset?.ability_preset_grade ?? ''}
          infos={selectedPreset?.ability_info ?? []}
        />
      </div>
    </div>
  )
}
