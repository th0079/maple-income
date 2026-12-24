import type { ZeroForm, ZeroLookImage, ZeroLookQuery, ZeroLookUpdate } from '@shared/types'
import { toKstDateStr } from '@shared/kstTime'
import { getCharacterResourceQuietly } from './nexonClient'

/**
 * 제로의 알파·베타 이미지 찾기.
 * character/basic의 이미지는 조회 시점에 조작 중이던 한 명뿐이고, 누구인지는 캐시 장비 조회의
 * character_look_mode(0 알파, 1 베타)로만 알 수 있다. 다른 한 명은 날짜별 데이터를 어제부터 거슬러 올라가며
 * 그 모습이던 가장 최근 날의 이미지를 쓴다 (이미지 주소의 외형 코드는 조회마다 바뀌어 직접 만들 수 없다)
 */

/** 처음 찾을 때 거슬러 올라가는 날 수 */
const SCAN_DAYS = 30
/** 데이터 없는 날이 이만큼 이어지면 그만 찾는다 (캐릭터 생성·월드 리프 전, 어제 데이터 준비 중) */
const EMPTY_DAYS_LIMIT = 3

function shiftDate(date: string, days: number): string {
  return new Date(Date.parse(`${date}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10)
}

async function readForm(
  ocid: string,
  options?: { date: string; fresh?: boolean }
): Promise<ZeroForm | null> {
  const response = (await getCharacterResourceQuietly(
    'character/cashitem-equipment',
    ocid,
    options
  )) as { character_look_mode?: unknown } | null
  const mode = String(response?.character_look_mode ?? '')
  return mode === '0' ? 'alpha' : mode === '1' ? 'beta' : null
}

/** 저장본이 아니라 넥슨에서 받는다 (refreshedAt이 30일 갱신 기준이라) */
async function readImage(ocid: string, date: string, today: string): Promise<ZeroLookImage | null> {
  const response = (await getCharacterResourceQuietly('character/basic', ocid, {
    date,
    fresh: true
  })) as { character_image?: unknown } | null
  const url = response?.character_image
  return typeof url === 'string' && url ? { url, date, refreshedAt: today } : null
}

export async function getZeroLook({
  ocid,
  checkedThrough = null,
  renewDates
}: ZeroLookQuery): Promise<ZeroLookUpdate | null> {
  const form = await readForm(ocid)
  if (!form) return null
  const wanted: ZeroForm = form === 'alpha' ? 'beta' : 'alpha'
  const today = toKstDateStr(new Date())
  // 가지고 있는 다른 쪽 이미지가 오래됐으면 이미 확인한 날짜도 다시 본다
  const renewDate = renewDates?.[wanted]
  const since = renewDate ? null : checkedThrough

  let other: ZeroLookImage | null = null
  let latestDay = checkedThrough
  let emptyDays = 0
  for (let ago = 1; ago <= SCAN_DAYS && emptyDays < EMPTY_DAYS_LIMIT; ago += 1) {
    const date = shiftDate(today, -ago)
    if (since && date <= since) break
    const dayForm = await readForm(ocid, { date })
    if (!dayForm) {
      emptyDays += 1
      continue
    }
    emptyDays = 0
    // 데이터가 있던 가장 최근 날까지만 확인한 것으로 남긴다 (어제 데이터가 아직이면 다음에 다시 본다)
    if (!latestDay || date > latestDay) latestDay = date
    if (dayForm !== wanted) continue
    other = await readImage(ocid, date, today)
    if (other) break
  }

  // 최근 30일에 없으면 가지고 있던 이미지의 날짜를 다시 받는다
  if (!other && renewDate && (await readForm(ocid, { date: renewDate, fresh: true })) === wanted) {
    other = await readImage(ocid, renewDate, today)
  }
  return { form, today, other, checkedThrough: latestDay }
}
