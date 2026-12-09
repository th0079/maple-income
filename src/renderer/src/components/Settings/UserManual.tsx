import React, { useMemo, useState } from 'react'
import { ArrowRight, Lightbulb, Search } from 'lucide-react'
import { cx } from '../../design-system'
import {
  MANUAL_GROUPS,
  MANUAL_SECTIONS,
  type ManualPageId,
  type ManualSection
} from './userManualContent'

/** `버튼 이름`은 강조 칩으로 */
function RichText({ text }: { text: string }): React.JSX.Element {
  const parts = text.split('`')
  return (
    <>
      {parts.map((part, index) =>
        index % 2 === 1 ? (
          <span
            key={index}
            className="rounded bg-gray-100 px-1 py-px font-semibold text-gray-800 dark:bg-gray-700 dark:text-gray-100"
          >
            {part}
          </span>
        ) : (
          <React.Fragment key={index}>{part}</React.Fragment>
        )
      )}
    </>
  )
}

function matches(section: ManualSection, needle: string): boolean {
  if (!needle) return true
  const text = [
    section.title,
    section.summary,
    ...section.items.flatMap((item) => [item.title ?? '', item.body]),
    ...(section.tips ?? [])
  ]
    .join(' ')
    .replace(/\s+/g, '')
    .toLowerCase()
  return text.includes(needle)
}

function sectionAnchor(id: string): string {
  return `manual-${id}`
}

function ManualCard({
  section,
  onOpenPage
}: {
  section: ManualSection
  onOpenPage?: (page: ManualPageId) => void
}): React.JSX.Element {
  return (
    <section
      id={sectionAnchor(section.id)}
      data-manual-section={section.id}
      className="scroll-mt-4 rounded-2xl border border-gray-200 bg-white p-5 shadow-sm dark:border-gray-700 dark:bg-gray-800"
    >
      <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <h3 className="text-base font-extrabold text-gray-900 dark:text-gray-50">
            {section.title}
          </h3>
          <p className="mt-0.5 text-sm text-gray-500 dark:text-gray-400">{section.summary}</p>
        </div>
        {section.page && onOpenPage && (
          <button
            type="button"
            onClick={() => section.page && onOpenPage(section.page)}
            className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-blue-200 px-2.5 py-1 text-xs font-semibold text-blue-600 transition hover:bg-blue-50 dark:border-blue-500/40 dark:text-blue-300 dark:hover:bg-blue-950/40"
          >
            이 화면 열기
            <ArrowRight size={13} />
          </button>
        )}
      </div>

      <ol className="space-y-2.5">
        {section.items.map((item, index) => (
          <li key={index} className="flex gap-2.5 text-sm leading-relaxed">
            {section.ordered ? (
              <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-blue-600 text-[11px] font-bold text-white">
                {index + 1}
              </span>
            ) : (
              <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-gray-300 dark:bg-gray-600" />
            )}
            <span className="min-w-0 text-gray-700 dark:text-gray-300">
              {item.title && (
                <strong className="mr-1.5 font-bold text-gray-900 dark:text-gray-100">
                  {item.title}
                </strong>
              )}
              <RichText text={item.body} />
            </span>
          </li>
        ))}
      </ol>

      {section.tips && section.tips.length > 0 && (
        <div className="mt-4 space-y-1.5 rounded-xl bg-amber-50 p-3 dark:bg-amber-950/30">
          {section.tips.map((tip, index) => (
            <p
              key={index}
              className="flex gap-2 text-xs leading-relaxed text-amber-800 dark:text-amber-200"
            >
              <Lightbulb size={14} className="mt-0.5 shrink-0 text-amber-500" />
              <span>
                <RichText text={tip} />
              </span>
            </p>
          ))}
        </div>
      )}
    </section>
  )
}

/** 설정 > 사용설명서 — 왼쪽 목차, 오른쪽 화면별 설명 (검색, [이 화면 열기]) */
export default function UserManual({
  onOpenPage
}: {
  onOpenPage?: (page: ManualPageId) => void
}): React.JSX.Element {
  const [query, setQuery] = useState('')
  const needle = query.replace(/\s+/g, '').toLowerCase()
  const visible = useMemo(
    () => MANUAL_SECTIONS.filter((section) => matches(section, needle)),
    [needle]
  )

  const jumpTo = (id: string): void => {
    document
      .getElementById(sectionAnchor(id))
      ?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[13rem_minmax(0,1fr)]">
      <nav
        aria-label="사용설명서 목차"
        className="h-fit space-y-2 rounded-2xl border border-gray-200 bg-white p-3 lg:sticky lg:top-4 lg:space-y-4 lg:p-4 dark:border-gray-700 dark:bg-gray-800"
      >
        {MANUAL_GROUPS.map((group) => {
          const sections = visible.filter((section) => section.group === group)
          if (sections.length === 0) return null
          return (
            // 좁은 창: 묶음마다 한 줄 칩 · 넓은 창(lg): 왼쪽 세로 목차
            <div key={group} className="flex flex-wrap items-center gap-1 lg:block">
              <p className="w-full px-1 text-[11px] font-bold text-gray-400 sm:w-20 lg:mb-1 lg:w-auto lg:px-2 dark:text-gray-500">
                {group}
              </p>
              <ul className="contents lg:block lg:space-y-0.5">
                {sections.map((section) => (
                  <li key={section.id}>
                    <button
                      type="button"
                      onClick={() => jumpTo(section.id)}
                      className="rounded-full border border-gray-200 px-2.5 py-0.5 text-xs text-gray-700 transition hover:bg-gray-100 lg:w-full lg:rounded-lg lg:border-0 lg:px-2 lg:py-1 lg:text-left lg:text-sm dark:border-gray-600 dark:text-gray-200 dark:hover:bg-gray-700/60"
                    >
                      {section.title}
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )
        })}
        {visible.length === 0 && (
          <p className="px-2 text-xs text-gray-400 dark:text-gray-500">찾는 내용이 없습니다</p>
        )}
      </nav>

      <div className="min-w-0 space-y-4">
        <label className="relative block">
          <Search
            size={14}
            className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-gray-400"
          />
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="궁금한 기능 검색 (예: 백업, 파티, 자동 모드)"
            aria-label="사용설명서 검색"
            className={cx(
              'h-10 w-full rounded-xl border border-gray-300 bg-white pr-3 pl-8 text-sm',
              'dark:border-gray-600 dark:bg-gray-800 dark:text-gray-100'
            )}
          />
        </label>

        {visible.map((section, index) => {
          const showGroup = index === 0 || visible[index - 1].group !== section.group
          return (
            <React.Fragment key={section.id}>
              {showGroup && (
                <h2 className="px-1 pt-2 text-sm font-bold text-gray-500 dark:text-gray-400">
                  {section.group}
                </h2>
              )}
              <ManualCard section={section} onOpenPage={onOpenPage} />
            </React.Fragment>
          )
        })}

        {visible.length === 0 && (
          <p className="py-16 text-center text-sm text-gray-500 dark:text-gray-400">
            찾는 내용이 없습니다
          </p>
        )}
      </div>
    </div>
  )
}
