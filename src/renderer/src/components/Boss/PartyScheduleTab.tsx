import React, { useEffect, useMemo, useState } from 'react'
import type { BossPartyDay, BossPartyMemo, Character } from '@shared/types'
import { useNotesStore } from '../../stores/notesStore'
import { useCharacterStore } from '../../stores/characterStore'
import { DifficultyBadge, cx } from '../../design-system'
import { getNow } from '../../utils/resetTracker'
import { buildWeeklyPartySchedule, kstPartyDay } from '../../utils/bossPage'
import { getPartyBosses } from '../../utils/bossParty'
import { getBossImageUrl } from '../../registries/boss'
import CharacterMetaLine from '../Common/CharacterMetaLine'

const TICK_MS = 60_000

/** 요일 글자색 — 토요일 파랑, 일요일 빨강 */
const DAY_TEXT_CLASS: Partial<Record<BossPartyDay, string>> = {
  토: 'text-blue-600 dark:text-blue-400',
  일: 'text-rose-600 dark:text-rose-400'
}

/** 파티의 내 캐릭터 이름 뱃지 (지금 캐릭터 이름 우선, 없으면 파티에 저장한 이름) */
function PartyCharacter({
  party,
  liveCharacter
}: {
  party: BossPartyMemo
  liveCharacter: Character | undefined
}): React.JSX.Element | null {
  const name = liveCharacter?.name ?? party.characterName
  if (!name) return null
  // 요일 칸이 좁아 월드를 이름 아래 줄에 둔다
  return (
    <span
      data-party-character
      className="flex max-w-full min-w-0 flex-col rounded-md bg-gray-100 px-1.5 py-0.5 dark:bg-gray-700/60"
    >
      <span className="truncate text-[11px] font-semibold text-gray-700 dark:text-gray-200">
        {name}
      </span>
      <CharacterMetaLine
        character={{ worldName: liveCharacter?.worldName ?? party.worldName }}
        className="text-[10px] text-gray-500 dark:text-gray-400"
      />
    </span>
  )
}

/** 주간 파티 일정표 — 목~수 7칸에 파티를 시각 순으로(어느 캐릭터 파티인지 함께). 누르면 보스 파티 탭 */
export default function PartyScheduleTab({
  onOpenParties
}: {
  onOpenParties: () => void
}): React.JSX.Element {
  const parties = useNotesStore((state) => state.data.bossParties)
  const characters = useCharacterStore((state) => state.characters)
  const characterById = useMemo(
    () => new Map(characters.map((character) => [character.id, character])),
    [characters]
  )
  const liveCharacterOf = (party: BossPartyMemo): Character | undefined =>
    party.characterId ? characterById.get(party.characterId) : undefined
  const [nowMs, setNowMs] = useState(() => getNow().getTime())

  useEffect(() => {
    const timer = window.setInterval(() => setNowMs(getNow().getTime()), TICK_MS)
    return () => window.clearInterval(timer)
  }, [])

  const schedule = useMemo(() => buildWeeklyPartySchedule(parties), [parties])
  const today = kstPartyDay(nowMs)

  if (parties.length === 0) {
    return (
      <div className="flex flex-col items-center gap-3 py-16 text-sm text-gray-500 dark:text-gray-400">
        등록한 보스 파티가 없습니다
        <button
          type="button"
          onClick={onOpenParties}
          className="rounded-lg bg-violet-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-violet-500"
        >
          파티 등록하기
        </button>
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="overflow-x-auto">
        {/* 위 여백: 오늘 꼬리표가 칸 위 테두리에 걸친다 (가로 스크롤 상자가 넘친 부분을 자르므로) */}
        <div className="grid min-w-[42rem] grid-cols-7 gap-2 pt-2.5">
          {schedule.days.map(({ day, items }) => {
            const isToday = day === today
            return (
              <section
                key={day}
                data-party-schedule-day={day}
                className={cx(
                  'relative flex min-h-[12rem] flex-col gap-2 rounded-2xl border p-2',
                  isToday
                    ? 'border-violet-300 bg-violet-50/70 dark:border-violet-500/50 dark:bg-violet-950/30'
                    : 'border-gray-200 bg-white dark:border-gray-700 dark:bg-gray-800'
                )}
              >
                {isToday && (
                  <span className="absolute -top-2.5 right-2 rounded-full bg-violet-600 px-1.5 py-0.5 text-[10px] leading-none font-bold text-white shadow-sm">
                    오늘
                  </span>
                )}
                <h3 className="flex items-center gap-1 px-1 text-sm font-bold whitespace-nowrap">
                  <span className={DAY_TEXT_CLASS[day] ?? 'text-gray-700 dark:text-gray-200'}>
                    {day}
                  </span>
                  {day === '목' && (
                    <span className="shrink-0 rounded-md bg-rose-100 px-1.5 py-0.5 text-[10px] font-bold text-rose-600 dark:bg-rose-500/15 dark:text-rose-300">
                      주간 초기화
                    </span>
                  )}
                </h3>
                {items.map(({ party, time }) => {
                  // 여러 보스를 함께 도는 파티는 첫 보스만 보이고 나머지는 +n
                  const [primary, ...others] = getPartyBosses(party)
                  const imageUrl = getBossImageUrl(primary.bossName)
                  return (
                    <button
                      key={party.id}
                      type="button"
                      onClick={onOpenParties}
                      className="flex w-full min-w-0 flex-col items-start gap-1 overflow-hidden rounded-xl border border-gray-200 bg-white p-2 text-left transition-colors hover:border-violet-400 dark:border-gray-600 dark:bg-gray-900/40 dark:hover:border-violet-500"
                    >
                      <span
                        className={cx(
                          'text-xs font-bold tabular-nums',
                          time ? 'text-violet-600 dark:text-violet-300' : 'text-gray-400'
                        )}
                      >
                        {time ?? '시각 미정'}
                      </span>
                      <span className="line-clamp-2 text-xs font-semibold text-gray-800 dark:text-gray-100">
                        {party.title.trim() || party.bossName}
                      </span>
                      <PartyCharacter party={party} liveCharacter={liveCharacterOf(party)} />
                      <span className="flex min-w-0 max-w-full flex-wrap items-center gap-1">
                        {imageUrl && (
                          <img src={imageUrl} alt="" className="h-4 w-4 shrink-0 rounded" />
                        )}
                        <span className="truncate text-[11px] text-gray-500 dark:text-gray-400">
                          {primary.bossName}
                        </span>
                        <DifficultyBadge
                          difficulty={primary.difficulty}
                          size="sm"
                          className="shrink-0"
                        />
                        {others.length > 0 && (
                          <span
                            data-party-more-bosses
                            title={others
                              .map((boss) => `${boss.bossName} ${boss.difficulty}`)
                              .join(', ')}
                            className="shrink-0 rounded-md bg-gray-900/70 px-1 py-px text-[10px] leading-none font-bold text-white dark:bg-gray-600"
                          >
                            +{others.length}
                          </span>
                        )}
                      </span>
                    </button>
                  )
                })}
              </section>
            )
          })}
        </div>
      </div>

      {schedule.unscheduled.length > 0 && (
        <section className="rounded-2xl border border-gray-200 bg-white p-3 dark:border-gray-700 dark:bg-gray-800">
          <h3 className="mb-2 text-sm font-bold text-gray-700 dark:text-gray-200">일정 미정</h3>
          <div className="flex flex-wrap gap-2">
            {schedule.unscheduled.map((party) => (
              <button
                key={party.id}
                type="button"
                onClick={onOpenParties}
                className="flex items-center gap-1.5 rounded-lg border border-gray-200 px-2.5 py-1 text-xs font-semibold text-gray-700 transition-colors hover:border-violet-400 dark:border-gray-600 dark:text-gray-200"
              >
                {party.title.trim() || party.bossName}
                <PartyCharacter party={party} liveCharacter={liveCharacterOf(party)} />
              </button>
            ))}
          </div>
        </section>
      )}
    </div>
  )
}
