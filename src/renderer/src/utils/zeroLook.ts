import type {
  ZeroForm,
  ZeroLook,
  ZeroLookImage,
  ZeroLookQuery,
  ZeroLookUpdate
} from '@shared/types'

const ZERO_CLASS_NAME = '제로'
/** 넥슨 데이터는 30일 안에 갱신한다. 그 전에 여유를 두고 다시 받는다 */
const RENEW_AFTER_DAYS = 25
const KEEP_DAYS = 30

export interface ZeroPair {
  alpha: string
  beta: string
}

export interface ZeroLookOwner {
  avatarUrl?: string | null
  zeroLook?: ZeroLook | null
}

export function isZeroClass(className: string | null | undefined): boolean {
  return className === ZERO_CLASS_NAME
}

/** 알파·베타 이미지가 모두 있을 때만 두 주소 (하나뿐이면 null — 평소처럼 한 명만 그린다) */
export function getZeroPair(look: ZeroLook | null | undefined): ZeroPair | null {
  return look?.alpha && look.beta ? { alpha: look.alpha.url, beta: look.beta.url } : null
}

/** 이미지 주소로 그 캐릭터의 알파·베타 이미지를 찾는다 */
export function findZeroLook(
  owners: readonly ZeroLookOwner[],
  avatarUrl: string | null | undefined
): ZeroLook | null {
  if (!avatarUrl) return null
  return owners.find((owner) => owner.zeroLook && owner.avatarUrl === avatarUrl)?.zeroLook ?? null
}

function daysSince(date: string, today: string): number {
  return Math.round((Date.parse(today) - Date.parse(date)) / 86_400_000)
}

/** 다음 조회에 넘길 값: 이미 확인한 날짜와, 받은 지 오래된 이미지의 날짜 */
export function buildZeroLookQuery(
  ocid: string,
  previous: ZeroLook | null | undefined,
  today: string
): ZeroLookQuery {
  const renewDates: ZeroLookQuery['renewDates'] = {}
  for (const form of ['alpha', 'beta'] as const) {
    const image = previous?.[form]
    if (image && daysSince(image.refreshedAt, today) >= RENEW_AFTER_DAYS) {
      renewDates[form] = image.date
    }
  }
  return { ocid, checkedThrough: previous?.checkedThrough ?? null, renewDates }
}

/** 조작 중인 쪽은 방금 받은 이미지로, 다른 쪽은 새로 찾은 이미지로 바꾼다 (못 찾으면 30일까지 그대로 둔다) */
export function mergeZeroLook(
  previous: ZeroLook | null | undefined,
  update: ZeroLookUpdate,
  liveUrl: string
): ZeroLook {
  const otherForm: ZeroForm = update.form === 'alpha' ? 'beta' : 'alpha'
  const stored = previous?.[otherForm] ?? null
  const kept = stored && daysSince(stored.refreshedAt, update.today) <= KEEP_DAYS ? stored : null
  const live: ZeroLookImage = { url: liveUrl, date: update.today, refreshedAt: update.today }
  const other = update.other ?? kept
  return {
    alpha: update.form === 'alpha' ? live : other,
    beta: update.form === 'beta' ? live : other,
    checkedThrough: update.checkedThrough
  }
}
