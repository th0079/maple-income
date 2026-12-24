import React, { useState } from 'react'
import { ScrollText } from 'lucide-react'
import type { Character, PotionSessionEntry } from '@shared/types'
import { usePotionSessionStore } from '../../stores/potionSessionStore'
import { notifySuccess } from '../../stores/noticeStore'
import { reportPersistError } from '../../utils/errorReporting'
import {
  formatDuration,
  fromDateTimeInput,
  toDateInputValue,
  toTimeInputValue
} from '../../utils/dateInput'
import { formatMeso } from '../../utils/incomeCalculator'
import { formatMesoInput, parseMesoInput } from '../../utils/koreanNumber'
import FormDialog, { FORM_FIELD_CLASS, FormField } from '../Common/FormDialog'
import KoreanAmountHint from '../Common/KoreanAmountHint'
import { formatCharacterLabel } from '../../utils/characterMeta'

/** 숫자만 남긴다 (음수 기호·소수점 입력 막기) */
function digitsOnly(value: string): string {
  return value.replace(/[^0-9]/g, '')
}

/** 분 입력: 숫자만, 59를 넘으면 59 */
function clampMinutes(value: string): string {
  const digits = digitsOnly(value)
  return digits && Number(digits) > 59 ? '59' : digits
}

/**
 * 사냥 기록 편집 팝업 (사냥 기록 화면과 가계부의 `사냥 연동` 항목에서 연다).
 * 저장하면 이어진 가계부 항목(금액·메모·캐릭터·날짜)도 함께 바뀐다
 */
export default function PotionSessionEditModal({
  entry,
  characters,
  onClose
}: {
  entry: PotionSessionEntry
  characters: Character[]
  onClose: () => void
}): React.JSX.Element {
  const updateEntry = usePotionSessionStore((state) => state.updateEntry)
  const [date, setDate] = useState(() => toDateInputValue(entry.date))
  const [time, setTime] = useState(() => toTimeInputValue(entry.date))
  // 캐릭터 없이 남은 예전 기록은 새 항목 입력과 같이 대표 캐릭터(목록 맨 위)를 기본으로 고른다
  const [characterId, setCharacterId] = useState(() => entry.characterId || characters[0]?.id || '')
  const [hours, setHours] = useState(String(Math.floor(entry.durationMinutes / 60)))
  const [minutes, setMinutes] = useState(String(entry.durationMinutes % 60))
  const [meso, setMeso] = useState(() => formatMesoInput(String(entry.mesoEarned)))
  const [solErda, setSolErda] = useState(String(entry.solErdaFragmentCount))
  const [memo, setMemo] = useState(entry.memo ?? '')
  const [saving, setSaving] = useState(false)

  // 추가 폼처럼 0 이상의 정수만 읽는다 (분은 0~59)
  const hourCount = Math.max(0, parseInt(hours || '0', 10) || 0)
  const minuteCount = Math.min(59, Math.max(0, parseInt(minutes || '0', 10) || 0))
  const durationMinutes = hourCount * 60 + minuteCount
  const mesoEarned = parseMesoInput(meso)
  const solErdaFragmentCount = Math.max(0, parseInt(solErda || '0', 10) || 0)
  // 추가할 때와 같이 사냥 시간과, 메소나 조각 중 하나는 있어야 한다
  const canSave = durationMinutes > 0 && (mesoEarned > 0 || solErdaFragmentCount > 0) && !!date

  async function handleSave(): Promise<void> {
    setSaving(true)
    try {
      await updateEntry(entry.id, {
        durationMinutes,
        mesoEarned,
        solErdaFragmentCount,
        characterId: characterId || undefined,
        memo,
        date: fromDateTimeInput(date, time || '00:00')
      })
      notifySuccess(
        `사냥 기록 수정 · ${formatDuration(durationMinutes)} · ${formatMeso(mesoEarned)}`
      )
      onClose()
    } catch (err) {
      reportPersistError(err)
    } finally {
      setSaving(false)
    }
  }

  return (
    <FormDialog
      title="사냥 기록 편집"
      description={entry.ledgerEntryId ? '가계부의 사냥 연동 항목도 함께 바뀝니다.' : undefined}
      icon={ScrollText}
      iconClassName="bg-purple-500/15 text-purple-600 dark:text-purple-400"
      canSave={canSave}
      saving={saving}
      onSave={() => void handleSave()}
      onClose={onClose}
    >
      <div className="grid grid-cols-2 gap-3">
        <FormField label="날짜">
          <input
            type="date"
            value={date}
            onChange={(event) => setDate(event.target.value)}
            className={FORM_FIELD_CLASS}
          />
        </FormField>
        <FormField label="시각">
          <input
            type="time"
            value={time}
            onChange={(event) => setTime(event.target.value)}
            className={FORM_FIELD_CLASS}
          />
        </FormField>
        <FormField label="캐릭터" className="col-span-2">
          <select
            value={characterId}
            onChange={(event) => setCharacterId(event.target.value)}
            className={FORM_FIELD_CLASS}
          >
            {/* 지운 캐릭터의 기록은 그대로 보여 줘, 고르지 않으면 바뀌지 않게 한다 */}
            {characters.length === 0 && <option value="">등록된 캐릭터 없음</option>}
            {characterId && !characters.some((c) => c.id === characterId) && (
              <option value={characterId}>알 수 없는 캐릭터</option>
            )}
            {characters.map((c) => (
              <option key={c.id} value={c.id}>
                {formatCharacterLabel(c.name, c.worldName)}
              </option>
            ))}
          </select>
        </FormField>
        <FormField label="사냥 시간">
          <div className="flex items-center gap-1.5">
            <input
              type="number"
              min={0}
              value={hours}
              onChange={(event) => setHours(digitsOnly(event.target.value))}
              aria-label="사냥 시간 (시간)"
              className={FORM_FIELD_CLASS}
            />
            <span className="shrink-0 text-gray-500">시간</span>
            <input
              type="number"
              min={0}
              max={59}
              value={minutes}
              onChange={(event) => setMinutes(clampMinutes(event.target.value))}
              aria-label="사냥 시간 (분)"
              className={FORM_FIELD_CLASS}
            />
            <span className="shrink-0 text-gray-500">분</span>
          </div>
        </FormField>
        <FormField label="솔 에르다 조각">
          <input
            type="number"
            min={0}
            value={solErda}
            onChange={(event) => setSolErda(digitsOnly(event.target.value))}
            className={FORM_FIELD_CLASS}
          />
        </FormField>
        <FormField label="획득 메소" className="col-span-2">
          {/* 아래 한글 금액(조/억/만) 자리를 비워 둬 다음 줄과 겹치지 않게 한다 */}
          <div className="relative mb-4">
            <input
              type="text"
              inputMode="numeric"
              value={meso}
              onChange={(event) => setMeso(formatMesoInput(event.target.value))}
              className={`${FORM_FIELD_CLASS} font-semibold tabular-nums`}
            />
            <KoreanAmountHint value={meso} />
          </div>
        </FormField>
        <FormField label="메모" className="col-span-2">
          <input
            type="text"
            value={memo}
            onChange={(event) => setMemo(event.target.value)}
            placeholder="선택 입력"
            className={FORM_FIELD_CLASS}
          />
        </FormField>
      </div>
    </FormDialog>
  )
}
