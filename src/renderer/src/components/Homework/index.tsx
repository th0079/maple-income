import React, { useEffect, useMemo, useState } from 'react'
import { Check, CheckCircle2, Circle, ClipboardCheck, HelpCircle, User, X } from 'lucide-react'
import { useShallow } from 'zustand/react/shallow'
import type { Character } from '@shared/types'
import { CHARACTER_FACE_CLASS } from '../../utils/characterFace'
import CharacterImage from '../Common/CharacterImage'
import { useCharacterStore } from '../../stores/characterStore'
import { useSettingsStore } from '../../stores/settingsStore'
import { useHomeworkStore, type HomeworkEntry } from '../../stores/homeworkStore'
import { useWorldScope } from '../../hooks/useWorldScope'
import { useDragScroll } from '../../hooks/useDragScroll'
import { scopeCharacters } from '../../utils/worldScope'
import {
  EXTREME_MONSTER_PARK_QUEST,
  buildHomeworkColumns,
  characterHomework,
  countVisibleHomework,
  groupHomeworkColumns,
  homeworkDetail,
  homeworkProgressText,
  isTrackedHomework,
  mergeSharedHomework,
  sharedHomeworkDoers,
  EPIC_DUNGEON_WEEKLY_LIMIT,
  type CharacterHomework,
  type HomeworkColumn,
  type HomeworkCycle,
  type HomeworkItem
} from '../../utils/homework'
import { homeworkIcon } from '../../utils/homeworkIcons'
import { homeworkQuestActions } from '../../utils/questTriggers'
import { reportQuestAction } from '../../stores/progressStore'
import { reportPersistError } from '../../utils/errorReporting'
import PageHeader from '../Common/PageHeader'
import WorldIcon from '../Common/WorldIcon'
import RefreshSpinIcon from '../Common/RefreshSpinIcon'
import { useRefreshSpin } from '../../hooks/useRefreshSpin'
import {
  Button,
  Callout,
  FilterTabs,
  IconButton,
  cx,
  type FilterTabOption
} from '../../design-system'
import NexonAttribution from '../Common/NexonAttribution'
import ApiKeyNotice from '../Common/ApiKeyNotice'
import { formatSavedAt } from '../../utils/savedAtText'
import CharacterMetaLine from '../Common/CharacterMetaLine'

type ViewMode = 'registered' | 'all'

const VIEW_OPTIONS: Array<FilterTabOption<ViewMode>> = [
  { value: 'registered', label: '등록한 컨텐츠', title: '스케줄러에 등록한 컨텐츠만' },
  { value: 'all', label: '전체', title: '모든 컨텐츠' }
]

const SECTION_CLASS =
  'rounded-2xl border border-gray-200 bg-white shadow-sm dark:border-gray-700 dark:bg-gray-800'
/**
 * 가로로 넘길 때 캐릭터 칸이 남도록 고정 (바탕을 칠해 뒤 칸을 가린다).
 * 표는 칸 사이 간격(border-spacing) 없이 칸 안쪽 여백으로 띄워, 넘긴 칸이 고정 칸 옆 틈으로 비치지 않게 한다
 */
const STICKY_CELL_CLASS =
  'sticky left-0 z-10 bg-white pl-4 pr-3 text-left dark:bg-gray-800 border-r border-gray-100 dark:border-gray-700'
/** 숙제 칸 폭 (모든 칸을 같은 폭으로 두어 표가 화면 폭에 맞춰 늘어나지 않게 한다) */
const COLUMN_CLASS = 'w-16 min-w-16 max-w-16 px-[3px]'
/** 점수 칸은 백만 단위(9,999,999)까지 들어가게 넓힌다 */
const SCORE_COLUMN_CLASS = 'w-24 min-w-24 max-w-24 px-[3px]'
const TILE_CLASS = 'flex h-10 w-full items-center justify-center rounded-lg'

/** 표에 줄을 그리지 못한 캐릭터의 사유 (불러오는 중이거나 ok면 null) */
function entryMessage(entry: HomeworkEntry | undefined): string | null {
  if (!entry) return null
  switch (entry.state) {
    case 'ok':
      return null
    case 'empty':
      return '오늘 스케줄러 기록이 없습니다. 오늘 접속하지 않았을 수 있습니다.'
    case 'unavailable':
      return '스케줄러 정보를 받을 수 없습니다. API 키와 다른 넥슨 계정의 캐릭터이거나 기록이 없습니다.'
    case 'no-ocid':
      return '캐릭터 식별자가 없습니다. 대시보드에서 캐릭터 정보를 새로고침해 주세요.'
    case 'error':
      return entry.message
  }
}

function CharacterAvatar({ avatarUrl }: { avatarUrl: string | null }): React.JSX.Element {
  return (
    <div className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-gray-100 text-gray-400 dark:bg-gray-700/60">
      {avatarUrl ? (
        <CharacterImage face src={avatarUrl} className={CHARACTER_FACE_CLASS} />
      ) : (
        <User size={16} />
      )}
    </div>
  )
}

/** 숙제 한 칸: 상태를 바탕색 타일로 (완료 초록·진행 중 노랑·미완료 회색, 등록하지 않은 숙제는 빈 칸) */
function HomeworkTile({ item }: { item: HomeworkItem | undefined }): React.JSX.Element {
  if (!item) {
    return (
      <div title="스케줄러에 없음" className={cx(TILE_CLASS, 'text-gray-300 dark:text-gray-600')}>
        ·
      </div>
    )
  }
  // 칸은 한 캐릭터라도 등록했으면 보이지만(OR), 칸 안은 이 캐릭터 기준 — 등록하지 않았고 손대지 않았으면 빈 칸
  const detail = homeworkDetail(item)
  const title = `${item.name} · ${detail}`
  if (!isTrackedHomework(item)) {
    return (
      <div
        title={`${item.name} · 스케줄러에 등록하지 않음`}
        className={cx(TILE_CLASS, 'text-gray-300 dark:text-gray-600')}
      >
        ·
      </div>
    )
  }
  if (item.status === 'done') {
    return (
      <div
        title={title}
        data-homework-status="done"
        className={cx(
          TILE_CLASS,
          'bg-emerald-50 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-400'
        )}
      >
        {/* 점수 콘텐츠(지하 수로·플래그 레이스)는 체크 대신 점수를 크게 */}
        {item.isScore ? (
          <span data-homework-score className="text-sm font-bold tracking-tight tabular-nums">
            {item.nowCount.toLocaleString()}
          </span>
        ) : (
          <Check size={18} strokeWidth={3} />
        )}
      </div>
    )
  }
  if (item.status === 'progress') {
    return (
      <div
        title={title}
        data-homework-status="progress"
        className={cx(
          TILE_CLASS,
          'bg-amber-50 text-[11px] font-semibold text-amber-700 tabular-nums dark:bg-amber-500/15 dark:text-amber-400'
        )}
      >
        {homeworkProgressText(item)}
      </div>
    )
  }
  return (
    <div
      title={title}
      data-homework-status="todo"
      className={cx(
        TILE_CLASS,
        'bg-gray-100/80 text-[11px] font-semibold text-gray-400 tabular-nums dark:bg-gray-900/50 dark:text-gray-500'
      )}
    >
      {/* 숫자 진행도가 있는 칸(횟수 콘텐츠·익스트림 몬스터파크)만 적고 나머지는 -
          (퀘스트는 진행 중에 max_count 100으로 오기도 해서 횟수로 보지 않는다) */}
      {(!item.isQuest && item.maxCount > 0) || item.name === EXTREME_MONSTER_PARK_QUEST
        ? detail
        : '-'}
    </div>
  )
}

/** 타일 색 범례 (표 왼쪽 위 칸 아래쪽) */
function TileLegend(): React.JSX.Element {
  const items = [
    { label: '완료', className: 'bg-emerald-100 dark:bg-emerald-500/30' },
    { label: '진행 중', className: 'bg-amber-100 dark:bg-amber-500/30' },
    { label: '미완료', className: 'bg-gray-100 dark:bg-gray-900/70' }
  ]
  return (
    <div className="flex items-center gap-2.5 text-[11px] text-gray-400 dark:text-gray-500">
      {items.map((item) => (
        <span key={item.label} className="flex items-center gap-1 whitespace-nowrap">
          <span className={cx('h-2.5 w-2.5 rounded-sm', item.className)} />
          {item.label}
        </span>
      ))}
    </div>
  )
}

/** 공통 줄 하나 (넥슨 ID 공통 에픽 던전 또는 월드 공통 숙제) */
/** 월드 카드 안의 길드 묶음 (같은 월드·길드의 캐릭터끼리 합친 길드 숙제) */
interface GuildSection {
  guild: string
  items: readonly HomeworkItem[]
  /** 숙제 키 → 한 캐릭터 이름 */
  doers: Readonly<Record<string, readonly string[]>>
}

interface SharedGroup {
  key: string
  share: 'nexon' | 'world'
  title: string
  items: readonly HomeworkItem[]
  /** 월드 카드: 그 월드의 길드 묶음 (일간·주간 컨텐츠 아래) */
  guilds?: readonly GuildSection[]
}

/** 월드 공통 숙제의 한도 안내 (사용자 확인 2026-10-28) */
const WORLD_LIMIT_NOTES: Readonly<Record<string, string>> = {
  몬스터파크: '하루 월드당 14회',
  '[몬스터파크] 익스트림 몬스터파커에 도전해보겠나?': '주에 월드 내 2캐릭터',
  '[메이플 유니온] 주간 드래곤 퇴치': '월드당 주 1회',
  '[메이플 유니온] PC방 주간 드래곤 퇴치': '월드당 주 1회'
}

const SHARED_BOX_CLASS =
  'mx-4 mb-2 rounded-xl border border-gray-100 bg-gray-50 px-3 py-2 dark:border-gray-700 dark:bg-gray-900/40'

function itemTitle(item: HomeworkItem, note?: string): string {
  return [
    item.name,
    homeworkDetail(item),
    note ?? '',
    item.registered ? '' : '스케줄러에 등록하지 않음'
  ]
    .filter(Boolean)
    .join(' · ')
}

/** 넥슨 ID 공통 에픽 던전 — 배너 그림과 완료 표시, 주 3종을 채우면 남은 던전은 흐리게 */
function EpicDungeonStrip({ items }: { items: readonly HomeworkItem[] }): React.JSX.Element {
  const doneCount = items.filter((item) => item.status === 'done').length
  const limitReached = doneCount >= EPIC_DUNGEON_WEEKLY_LIMIT
  return (
    <div data-homework-shared="nexon" className={SHARED_BOX_CLASS}>
      <p className="mb-2 flex items-center gap-1.5 text-[11px] font-semibold text-gray-500 dark:text-gray-400">
        에픽 던전
        <span className="font-normal text-gray-400 dark:text-gray-500">
          넥슨 ID 공통 · 주 {EPIC_DUNGEON_WEEKLY_LIMIT}종
        </span>
        <span
          data-homework-epic-count
          className={cx(
            'rounded-full px-1.5 py-px text-[11px] font-semibold tabular-nums',
            limitReached
              ? 'bg-emerald-50 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-400'
              : 'bg-gray-100 text-gray-500 dark:bg-gray-700 dark:text-gray-300'
          )}
        >
          {Math.min(doneCount, EPIC_DUNGEON_WEEKLY_LIMIT)}/{EPIC_DUNGEON_WEEKLY_LIMIT}종
        </span>
      </p>
      <div className="flex flex-wrap gap-2">
        {items.map((item) => {
          const icon = homeworkIcon(item)
          const done = item.status === 'done'
          const skipped = limitReached && !done
          return (
            <div
              key={item.key}
              data-homework-shared-item={item.label}
              data-homework-status={item.status}
              title={itemTitle(
                item,
                skipped ? `이번 주 ${EPIC_DUNGEON_WEEKLY_LIMIT}종을 모두 했습니다` : undefined
              )}
              className={cx(
                'w-[120px] overflow-hidden rounded-lg border bg-white dark:bg-gray-800',
                done
                  ? 'border-emerald-400 dark:border-emerald-500/70'
                  : 'border-gray-200 dark:border-gray-700',
                (!isTrackedHomework(item) || skipped) && 'opacity-40'
              )}
            >
              {icon && (
                <img
                  src={icon}
                  alt=""
                  draggable={false}
                  className={cx('block h-[75px] w-[120px] object-cover', !done && 'opacity-70')}
                />
              )}
              <div className="flex items-center justify-between gap-1 px-2 py-1">
                <span className="truncate text-xs font-semibold text-slate-700 dark:text-slate-200">
                  {item.label}
                </span>
                {done ? (
                  <CheckCircle2
                    size={14}
                    className="shrink-0 text-emerald-500 dark:text-emerald-400"
                  />
                ) : (
                  <Circle size={14} className="shrink-0 text-gray-300 dark:text-gray-600" />
                )}
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}

/** 월드·길드 공통 숙제 — 그림·이름·상태, 아랫줄에 월드는 한도, 길드는 한 캐릭터 */
function SharedItemsStrip({
  group
}: {
  group: SharedGroup & { share: 'world' }
}): React.JSX.Element {
  const { title, items } = group
  // 아랫줄 글자: 월드 공통은 한도, 길드는 한 캐릭터
  const guildDoers = Object.assign(
    {},
    ...(group.guilds ?? []).map((guild) => guild.doers)
  ) as Record<string, readonly string[]>
  const noteOf = (item: HomeworkItem): string | undefined =>
    item.share === 'guild'
      ? guildDoers[item.key]?.join(', ') || undefined
      : WORLD_LIMIT_NOTES[item.name]
  const renderItem = (item: HomeworkItem): React.JSX.Element => {
    const icon = homeworkIcon(item)
    const note = noteOf(item)
    return (
      <div
        key={item.key}
        data-homework-shared-item={item.label}
        title={itemTitle(item, note)}
        className={cx(
          'flex min-w-0 max-w-[20rem] flex-1 basis-0 items-center gap-2 rounded-lg border border-gray-200 bg-white py-1.5 pr-1.5 pl-2 dark:border-gray-700 dark:bg-gray-800',
          !isTrackedHomework(item) && 'opacity-40'
        )}
      >
        {icon ? (
          <img
            src={icon}
            alt=""
            draggable={false}
            className="h-9 w-9 shrink-0 rounded-md object-contain"
          />
        ) : (
          <span className="h-9 w-9 shrink-0" aria-hidden />
        )}
        <div className="min-w-0 flex-1">
          <div className="truncate text-[13px] font-semibold text-slate-700 dark:text-slate-200">
            {item.label}
          </div>
          {note && (
            <div className="truncate text-[11px] text-gray-400 dark:text-gray-500">{note}</div>
          )}
        </div>
        <div className={cx(item.isScore ? 'w-24' : 'w-12', 'shrink-0')}>
          <HomeworkTile item={item} />
        </div>
      </div>
    )
  }

  // 월드마다 카드 한 장: 위에 월드 아이콘·이름, 한 줄에 일간 컨텐츠 → 주간 컨텐츠, 그 아래 길드
  const cycles = (
    [
      ['daily', '일간 컨텐츠'],
      ['weekly', '주간 컨텐츠']
    ] as const
  )
    .map(([cycle, label]) => ({ label, items: items.filter((item) => item.cycle === cycle) }))
    .filter((section) => section.items.length > 0)
  return (
    <div data-homework-shared="world" className={SHARED_BOX_CLASS}>
      <p
        data-homework-world-name
        className="mb-2 flex items-center gap-1.5 text-[11px] font-semibold text-gray-500 dark:text-gray-400"
      >
        <WorldIcon worldName={title || null} size={14} />
        {title || '월드 공통'}
      </p>
      {/* 칸은 '전체' 보기에서도 한 줄로 — 일간·주간 이름표는 묶음 위에 두어 줄의 폭을 쓰지 않는다 */}
      <div className="flex flex-nowrap items-end gap-3">
        {cycles.map((section, index) => (
          <div
            key={section.label}
            // 칸 수만큼 폭을 나눠 쓴다 (칸은 줄 폭을 똑같이 나눠 넘치지 않고, 긴 이름은 말줄임)
            style={{ flex: `${section.items.length} 1 0%` }}
            className={cx(
              'min-w-0',
              index > 0 && 'border-l border-gray-200 pl-3 dark:border-gray-700'
            )}
          >
            <p
              data-homework-cycle-label
              className="mb-1 text-[11px] font-semibold text-gray-500 dark:text-gray-400"
            >
              {section.label}
            </p>
            <div className="flex flex-nowrap gap-2">{section.items.map(renderItem)}</div>
          </div>
        ))}
      </div>
      {/* 같은 월드의 길드 숙제 — 일간·주간 컨텐츠 아래 길드마다 한 줄 */}
      {(group.guilds ?? []).map((guild) => (
        <div
          key={guild.guild}
          data-homework-guild={guild.guild}
          className="mt-2.5 border-t border-gray-200 pt-2 dark:border-gray-700"
        >
          <p
            data-homework-cycle-label
            className="mb-1 text-[11px] font-semibold text-gray-500 dark:text-gray-400"
          >
            길드 · {guild.guild}
          </p>
          <div className="flex flex-nowrap gap-2">{guild.items.map(renderItem)}</div>
        </div>
      ))}
    </div>
  )
}

interface HomeworkRow {
  character: Character
  items: readonly HomeworkItem[]
}

function HomeworkTable({
  cycle,
  title,
  rows,
  loading,
  viewMode
}: {
  cycle: HomeworkCycle
  title: string
  /** 숙제를 받은 캐릭터만 (못 받은 캐릭터는 페이지 아래 안내로) */
  rows: readonly HomeworkRow[]
  loading: boolean
  viewMode: ViewMode
}): React.JSX.Element {
  const columns: HomeworkColumn[] = useMemo(
    () =>
      buildHomeworkColumns(
        rows.map((row) => row.items),
        viewMode === 'registered'
      ),
    [rows, viewMode]
  )
  const groups = useMemo(() => groupHomeworkColumns(columns), [columns])
  const visibleKeys = useMemo(() => new Set(columns.map((column) => column.key)), [columns])
  const cycleName = cycle === 'daily' ? '일일' : '주간'
  const showTable = rows.length > 0 && columns.length > 0
  // 칸이 많아 화면 폭을 넘치면 표를 마우스로 끌어서 좌우로 넘긴다 (표는 불러온 뒤 그려지므로 내용이 바뀌면 다시 잰다)
  const {
    ref: scrollRef,
    handlers: dragHandlers,
    canScroll,
    isDragging
  } = useDragScroll<HTMLDivElement>(`${showTable}:${rows.length}:${columns.length}`)

  // 제목 — 표가 있으면 표 왼쪽 위 빈 칸(캐릭터 열 머리)에 넣어 제목과 첫 줄 사이 여백을 없앤다
  const summary = (
    <h2 className="text-base font-bold text-slate-800 dark:text-slate-100">{title}</h2>
  )

  return (
    <section className={SECTION_CLASS} data-homework-table={cycle}>
      {!showTable && <div className="px-4 pt-3 pb-2">{summary}</div>}
      {rows.length === 0 ? (
        <p className="px-5 pb-5 text-xs text-gray-500 dark:text-gray-400">
          {loading ? '불러오는 중…' : '컨텐츠를 받은 캐릭터가 없습니다.'}
        </p>
      ) : columns.length === 0 ? (
        <p className="px-5 pb-5 text-xs text-gray-500 dark:text-gray-400">
          게임 안 스케줄러에 등록한 {cycleName} 컨텐츠가 없습니다. 게임에서 스케줄러에 등록하거나
          &apos;전체&apos;로 바꿔 보세요.
        </p>
      ) : (
        <div
          ref={scrollRef}
          {...dragHandlers}
          data-homework-scroll
          className={cx(
            'overflow-x-auto rounded-b-2xl pt-3 pb-3',
            canScroll && 'cursor-grab select-none',
            isDragging && 'cursor-grabbing [&_*]:!cursor-grabbing'
          )}
        >
          <table className="border-separate border-spacing-0 text-xs">
            <thead>
              <tr>
                {/* 왼쪽 위 칸: 위에 제목(묶음 이름 줄 높이), 아래에 타일 색 범례(칸 이름 줄 높이) — 빈 칸을 남기지 않는다.
                    h-px는 표 칸 안의 h-full이 칸 높이를 따르게 하는 방법 */}
                <th
                  rowSpan={2}
                  className={cx(
                    STICKY_CELL_CLASS,
                    'h-px min-w-[11.5rem] pb-2 align-top font-normal'
                  )}
                >
                  <div className="flex h-full flex-col justify-between gap-2">
                    {summary}
                    <TileLegend />
                  </div>
                </th>
                {groups.map((group, index) => (
                  <th key={`${group.group}-${index}`} colSpan={group.span} className="px-1">
                    {group.title && (
                      <div className="border-b border-gray-200 pb-1 text-center text-[11px] font-semibold whitespace-nowrap text-gray-400 dark:border-gray-600 dark:text-gray-500">
                        {group.title}
                      </div>
                    )}
                  </th>
                ))}
              </tr>
              <tr>
                {columns.map((column) => {
                  const icon = homeworkIcon(column)
                  return (
                    <th
                      key={column.key}
                      title={column.name}
                      className={cx(
                        column.isScore ? SCORE_COLUMN_CLASS : COLUMN_CLASS,
                        'pt-1.5 pb-2 align-top'
                      )}
                    >
                      <div className="flex flex-col items-center gap-1">
                        {icon ? (
                          <img
                            src={icon}
                            alt=""
                            draggable={false}
                            data-homework-icon
                            className="h-8 w-8 rounded-md object-contain"
                          />
                        ) : (
                          <span className="h-8 w-8" aria-hidden />
                        )}
                        <span className="text-[11px] leading-tight font-semibold break-keep text-gray-600 dark:text-gray-300">
                          {column.label}
                        </span>
                      </div>
                    </th>
                  )
                })}
              </tr>
            </thead>
            <tbody>
              {rows.map(({ character, items }) => {
                const byKey = new Map(items.map((item) => [item.key, item]))
                // 진행도는 보이는 칸 기준 (한 캐릭터라도 등록한 칸이면 이 캐릭터도 센다)
                const count = countVisibleHomework(items, visibleKeys)
                const allDone = count.total > 0 && count.done === count.total
                return (
                  <tr key={character.id} data-homework-row={character.name}>
                    <th scope="row" className={cx(STICKY_CELL_CLASS, 'py-[3px] font-normal')}>
                      <div className="flex items-center gap-2.5">
                        <CharacterAvatar avatarUrl={character.avatarUrl} />
                        <div className="min-w-0 flex-1">
                          <div className="truncate text-sm leading-tight font-semibold text-slate-800 dark:text-slate-100">
                            {character.name}
                          </div>
                          <CharacterMetaLine
                            character={character}
                            className="text-xs text-gray-400 dark:text-gray-500"
                          />
                        </div>
                        {count.total > 0 && (
                          <span
                            data-homework-row-count
                            className={cx(
                              'shrink-0 rounded-full px-2 py-0.5 text-xs font-semibold tabular-nums',
                              allDone
                                ? 'bg-emerald-50 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-400'
                                : 'bg-gray-100 text-gray-500 dark:bg-gray-700 dark:text-gray-300'
                            )}
                          >
                            {count.done}/{count.total}
                          </span>
                        )}
                      </div>
                    </th>
                    {columns.map((column) => (
                      <td
                        key={column.key}
                        data-homework-cell={column.key}
                        className="px-[3px] py-[3px]"
                      >
                        <HomeworkTile item={byKey.get(column.key)} />
                      </td>
                    ))}
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}

/** 숙제를 받지 못한 캐릭터와 사유 (두 표 아래에 한 번만) */
function MissingCharacters({
  items
}: {
  items: readonly { character: Character; message: string }[]
}): React.JSX.Element {
  return (
    <section
      data-homework-missing-list
      className="rounded-2xl border border-dashed border-gray-200 px-5 py-4 dark:border-gray-700"
    >
      <h2 className="mb-2 text-xs font-semibold text-gray-500 dark:text-gray-400">
        컨텐츠를 받지 못한 캐릭터
      </h2>
      <ul className="space-y-2">
        {items.map(({ character, message }) => (
          <li
            key={character.id}
            data-homework-missing={character.name}
            className="flex items-center gap-2.5"
          >
            <CharacterAvatar avatarUrl={character.avatarUrl} />
            <div className="min-w-0">
              <div className="truncate text-sm font-semibold text-slate-700 dark:text-slate-200">
                {character.name}
              </div>
              <CharacterMetaLine
                character={character}
                className="text-[11px] text-gray-400 dark:text-gray-500"
              />
              <div className="text-[11px] text-gray-500 dark:text-gray-400">{message}</div>
            </div>
          </li>
        ))}
      </ul>
    </section>
  )
}

/**
 * 페이지 맨 위 공통 숙제 카드: 에픽 던전(넥슨 ID 공통) → 월드마다 카드 한 장(일간·주간 컨텐츠, 그 아래 길드).
 * 등록한 숙제 보기면 등록한 것만 남기고, 빈 줄은 그리지 않는다
 */
function SharedHomeworkSection({
  groups,
  viewMode
}: {
  groups: readonly SharedGroup[]
  viewMode: ViewMode
}): React.JSX.Element | null {
  const pick = (items: readonly HomeworkItem[]): readonly HomeworkItem[] =>
    viewMode === 'registered' ? items.filter(isTrackedHomework) : items
  const visible = groups
    .map((group) => ({
      ...group,
      items: pick(group.items),
      guilds: group.guilds
        ?.map((guild) => ({ ...guild, items: pick(guild.items) }))
        .filter((guild) => guild.items.length > 0)
    }))
    .filter((group) => group.items.length > 0 || (group.guilds?.length ?? 0) > 0)
  if (visible.length === 0) return null
  return (
    <section data-homework-shared-section className={cx(SECTION_CLASS, 'pt-3 pb-1')}>
      {visible.map((group) =>
        group.share === 'nexon' ? (
          <EpicDungeonStrip key={group.key} items={group.items} />
        ) : (
          <SharedItemsStrip key={group.key} group={{ ...group, share: group.share }} />
        )
      )}
    </section>
  )
}

function formatTime(timestamp: number): string {
  const date = new Date(timestamp)
  return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`
}

/**
 * 숙제 페이지: 캐릭터별 일일·주간 숙제 (스케줄러 API). 캐릭터를 줄, 숙제를 칸으로 둔 표 두 장.
 * 기본은 게임 안 스케줄러에 등록한 숙제만 보여 준다
 */
/** '등록한 컨텐츠' 안내 팝업. 바깥을 누르거나 Esc를 누르면 닫는다 */
function RegisterHelpDialog({ onClose }: { onClose: () => void }): React.JSX.Element {
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [onClose])

  return (
    <div
      className="fixed inset-0 z-[110] flex items-center justify-center bg-black/50 p-4"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="등록한 컨텐츠"
        data-homework-register-help
        className="w-full max-w-sm overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-2xl dark:border-gray-700 dark:bg-gray-800"
      >
        <div className="flex items-center justify-between border-b border-gray-200 px-5 py-3.5 dark:border-gray-700">
          <h2 className="text-base font-bold text-gray-900 dark:text-white">등록한 컨텐츠</h2>
          <IconButton icon={X} tone="muted" aria-label="닫기" title="닫기" onClick={onClose} />
        </div>
        <p className="px-5 py-4 text-sm text-gray-700 dark:text-gray-200">
          정확하게 확인하려면 모든 캐릭터의 게임 스케줄러에 컨텐츠를 등록하세요.
        </p>
        <div className="flex justify-end border-t border-gray-200 px-5 py-3 dark:border-gray-700">
          <Button size="lg" weight="bold" onClick={onClose}>
            확인
          </Button>
        </div>
      </div>
    </div>
  )
}

export default function Homework(): React.JSX.Element {
  const allCharacters = useCharacterStore((state) => state.characters)
  const refreshCharacterBasics = useCharacterStore((state) => state.refreshCharacterBasics)
  const hasApiKey = useSettingsStore((state) => state.hasApiKey)
  const { entries, loadingIds, loadAll } = useHomeworkStore(
    useShallow((state) => ({
      entries: state.entries,
      loadingIds: state.loadingIds,
      loadAll: state.loadAll
    }))
  )
  const { world } = useWorldScope()
  const characters = useMemo(() => scopeCharacters(allCharacters, world), [allCharacters, world])
  const [viewMode, setViewMode] = useState<ViewMode>('registered')
  const [helpOpen, setHelpOpen] = useState(false)
  // 캐릭터가 바뀌면(추가·삭제·월드 보기) 오래된 기록만 다시 받는다
  const characterKey = characters
    .map((character) => `${character.id}:${character.ocid ?? ''}`)
    .join('|')

  useEffect(() => {
    if (!hasApiKey || characters.length === 0) return
    void loadAll(characters)
    // characterKey가 캐릭터 목록의 변화를 대신한다
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [characterKey, hasApiKey, loadAll])

  const view = useMemo(() => {
    const loaded = characters.flatMap((character) => {
      const entry = entries[character.id]
      return entry?.state === 'ok' ? [{ character, entry }] : []
    })
    const worldGroups: { world: string; entries: CharacterHomework[] }[] = []
    const guildGroups: {
      world: string
      guild: string
      rows: { name: string; items: HomeworkItem[] }[]
    }[] = []
    for (const { character, entry } of loaded) {
      const world = character.worldName ?? ''
      const group = worldGroups.find((item) => item.world === world)
      if (group) group.entries.push(entry)
      else worldGroups.push({ world, entries: [entry] })
      if (!character.guildName) continue
      const row = { name: character.name, items: entry.weekly }
      const guild = guildGroups.find(
        (item) => item.world === world && item.guild === character.guildName
      )
      if (guild) guild.rows.push(row)
      else guildGroups.push({ world, guild: character.guildName, rows: [row] })
    }
    // 월드 공통은 월드마다 한 줄 (일간·주간 컨텐츠를 함께)
    const worldShared: SharedGroup[] = worldGroups.map(({ world, entries }) => ({
      key: `world:${world}`,
      share: 'world',
      title: world,
      guilds: guildGroups
        .filter((guild) => guild.world === world)
        .map(({ guild, rows }) => {
          const items = mergeSharedHomework(
            rows.map((row) => row.items),
            'guild'
          )
          return {
            guild,
            items,
            doers: Object.fromEntries(
              items.map((item) => [item.key, sharedHomeworkDoers(rows, item.key)])
            )
          }
        }),
      items: [
        ...mergeSharedHomework(
          entries.map((entry) => entry.daily),
          'world'
        ),
        ...mergeSharedHomework(
          entries.map((entry) => entry.weekly),
          'world'
        )
      ]
    }))
    const missing = characters.flatMap((character) => {
      const entry = entries[character.id]
      // 조회는 실패했지만 마지막으로 받은 목록으로 표에 그린 캐릭터도 사유와 그 목록의 시각을 적는다
      if (entry?.state === 'ok' && entry.cached) {
        return [
          {
            character,
            message: `저장된 정보 · ${formatSavedAt(entry.cached.savedAt)} · ${entry.cached.reason}`
          }
        ]
      }
      const message = entryMessage(entry)
      return message ? [{ character, message }] : []
    })
    return {
      daily: loaded.map(({ character, entry }) => ({
        character,
        items: characterHomework(entry.daily, !!character.guildName)
      })),
      weekly: loaded.map(({ character, entry }) => ({
        character,
        items: characterHomework(entry.weekly, !!character.guildName)
      })),
      // 공유 숙제는 캐릭터 줄이 아니라 맨 위 공통 카드로 — 넥슨 ID 공통(에픽 던전)은 모두 합치고,
      // 월드 공통(몬스터파크·익스트림 몬스터파크·유니온 드래곤)은 월드마다, 길드 공통(주간 미션·지하 수로·
      // 플래그 레이스)은 같은 월드·길드의 캐릭터끼리 합치고 한 캐릭터를 함께 적는다
      shared: [
        {
          key: 'nexon',
          share: 'nexon' as const,
          title: '에픽 던전',
          items: mergeSharedHomework(
            loaded.map(({ entry }) => entry.weekly),
            'nexon'
          )
        },
        ...worldShared
      ] satisfies SharedGroup[],
      missing
    }
  }, [characters, entries])

  // 게임에서 한 일(일일 퀘스트·몬스터파크·에픽 던전 등)을 확인하면 퀘스트를 채운다
  useEffect(() => {
    const homework = characters.flatMap((character) => {
      const entry = entries[character.id]
      return entry?.state === 'ok' ? [entry] : []
    })
    for (const action of homeworkQuestActions(homework)) reportQuestAction(action)
  }, [characters, entries])

  const loading = characters.some((character) => loadingIds.includes(character.id))
  const refreshSpin = useRefreshSpin(loading)
  const fetchedTimes = characters
    .map((character) => entries[character.id]?.fetchedAt)
    .filter((time): time is number => typeof time === 'number')
  const lastFetchedAt = fetchedTimes.length > 0 ? Math.max(...fetchedTimes) : null

  return (
    <div className="p-6 space-y-5">
      <PageHeader
        icon={ClipboardCheck}
        tone="emerald"
        title="스케줄러 컨텐츠"
        description="게임 안 스케줄러의 일일·주간 컨텐츠를 캐릭터별로 봅니다."
        actions={
          <>
            <IconButton
              icon={HelpCircle}
              tone="muted"
              aria-label="등록한 컨텐츠 안내"
              title="등록한 컨텐츠 안내"
              onClick={() => setHelpOpen(true)}
            />
            <FilterTabs
              variant="outlined"
              options={VIEW_OPTIONS}
              value={viewMode}
              onChange={setViewMode}
              size="sm"
              // 옆 새로고침(xl, 40px)과 높이를 맞춘다 (탭은 세로로 늘어난다)
              className="h-10"
              aria-label="컨텐츠 보기"
            />
            <Button
              size="xl"
              weight="medium"
              className="shrink-0 whitespace-nowrap"
              disabled={!hasApiKey || refreshSpin.spinning || characters.length === 0}
              onClick={() => {
                // 길드를 옮긴 캐릭터가 이전 길드 줄에 남지 않게 기본 정보(길드)도 함께 받는다
                refreshCharacterBasics(characters.map((character) => character.id)).catch(
                  reportPersistError
                )
                void loadAll(characters, { force: true })
              }}
            >
              <RefreshSpinIcon spin={refreshSpin} />
              새로고침
            </Button>
          </>
        }
      />

      {!hasApiKey ? (
        <ApiKeyNotice />
      ) : characters.length === 0 ? (
        allCharacters.length > 0 ? (
          <Callout tone="info">이 월드에 캐릭터가 없습니다</Callout>
        ) : (
          <Callout tone="info" title="캐릭터가 없습니다">
            대시보드에서 캐릭터를 추가하면 컨텐츠를 볼 수 있습니다.
          </Callout>
        )
      ) : (
        <>
          <SharedHomeworkSection groups={view.shared} viewMode={viewMode} />
          <HomeworkTable
            cycle="daily"
            title="일일 컨텐츠"
            rows={view.daily}
            loading={loading}
            viewMode={viewMode}
          />
          <HomeworkTable
            cycle="weekly"
            title="주간 컨텐츠"
            rows={view.weekly}
            loading={loading}
            viewMode={viewMode}
          />
          {view.missing.length > 0 && <MissingCharacters items={view.missing} />}
          <p className="text-[11px] leading-relaxed text-gray-400 dark:text-gray-500">
            {lastFetchedAt !== null && <>마지막 조회 {formatTime(lastFetchedAt)} · </>}
            퀘스트와 일반 콘텐츠는 캐릭터가 접속해 있거나 접속을 끝낼 때, 길드·에픽 던전·무릉도장은
            완료할 때 갱신됩니다. 컨텐츠 칸을 바꾸려면 게임 안 스케줄러에서 등록하세요.
          </p>
        </>
      )}
      {helpOpen && <RegisterHelpDialog onClose={() => setHelpOpen(false)} />}
      <NexonAttribution />
    </div>
  )
}
