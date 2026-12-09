import { useEffect, useState } from 'react'
import { nexonApi } from '../services/bridge'

const skillIconPromiseCache = new Map<string, Promise<string | null>>()
const resolvedSkillIconCache = new Map<string, string | null>()
const SKILL_ICON_RETRY_DELAY_MS = 1500
const SKILL_ICON_MAX_RETRY_COUNT = 1

type SkillIconResolveOptions = {
  forceRefresh?: boolean
}

function getCacheKey(icon: string | null | undefined): string {
  return (icon ?? '').trim()
}

function getRequestKey(icon: string | null | undefined, options?: SkillIconResolveOptions): string {
  const cacheKey = getCacheKey(icon)
  return options?.forceRefresh ? `${cacheKey}::force` : cacheKey
}

export function clearResolvedSkillIconCache(icons?: Array<string | null | undefined>): void {
  if (!icons) {
    resolvedSkillIconCache.clear()
    skillIconPromiseCache.clear()
    return
  }

  const cacheKeys = Array.from(new Set(icons.map(getCacheKey).filter(Boolean)))
  for (const cacheKey of cacheKeys) {
    resolvedSkillIconCache.delete(cacheKey)
    skillIconPromiseCache.delete(cacheKey)
    skillIconPromiseCache.delete(`${cacheKey}::force`)
  }
}

export async function resolveCachedSkillIcon(
  icon: string | null | undefined,
  options?: SkillIconResolveOptions
): Promise<string | null> {
  const cacheKey = getCacheKey(icon)
  if (!cacheKey) return null

  if (!options?.forceRefresh && resolvedSkillIconCache.has(cacheKey)) {
    return resolvedSkillIconCache.get(cacheKey) ?? null
  }

  const requestKey = getRequestKey(icon, options)
  const pending = skillIconPromiseCache.get(requestKey)
  if (pending) return pending

  const request = Promise.resolve(nexonApi.getCachedSkillIcon(icon, options))
    .then((resolvedIcon) => {
      if (resolvedIcon) {
        resolvedSkillIconCache.set(cacheKey, resolvedIcon)
      } else {
        resolvedSkillIconCache.delete(cacheKey)
      }
      return resolvedIcon ?? null
    })
    .catch((error) => {
      console.warn('[cachedSkillIcon] icon resolve failed', { icon: cacheKey, error })
      return null
    })
    .finally(() => {
      skillIconPromiseCache.delete(requestKey)
    })

  skillIconPromiseCache.set(requestKey, request)
  return request
}

export async function prefetchCachedSkillIcons(
  icons: Array<string | null | undefined>,
  options?: SkillIconResolveOptions
): Promise<void> {
  const uniqueIcons = Array.from(new Set(icons.map(getCacheKey).filter(Boolean)))
  if (uniqueIcons.length === 0) return

  try {
    await nexonApi.prefetchSkillIcons(uniqueIcons, options)
  } catch {
    // Ignore cache prefetch failures and let per-icon resolution retry on demand.
  }
}

export function useCachedSkillIcon(
  icon: string | null | undefined,
  options?: SkillIconResolveOptions & { refreshKey?: number }
): string | null {
  const cacheKey = getCacheKey(icon)
  const [cachedIcon, setCachedIcon] = useState<string | null>(
    () => resolvedSkillIconCache.get(cacheKey) ?? null
  )

  useEffect(() => {
    let active = true
    let retryTimeout: ReturnType<typeof setTimeout> | null = null

    if (!cacheKey) {
      return () => {
        active = false
      }
    }

    const run = async (): Promise<void> => {
      setCachedIcon(resolvedSkillIconCache.get(cacheKey) ?? null)
      for (let attempt = 0; attempt <= SKILL_ICON_MAX_RETRY_COUNT; attempt += 1) {
        const nextIcon = await resolveCachedSkillIcon(icon, options)
        if (!active) return

        setCachedIcon(nextIcon)

        if (nextIcon || attempt === SKILL_ICON_MAX_RETRY_COUNT) {
          if (!nextIcon) {
            console.debug('[cachedSkillIcon] icon retry exhausted', {
              icon: cacheKey,
              attempts: SKILL_ICON_MAX_RETRY_COUNT + 1
            })
          }
          return
        }

        await new Promise<void>((resolve) => {
          retryTimeout = setTimeout(resolve, SKILL_ICON_RETRY_DELAY_MS)
        })
      }
    }

    void run()

    return () => {
      active = false
      if (retryTimeout) clearTimeout(retryTimeout)
    }
  }, [icon, cacheKey, options?.forceRefresh, options?.refreshKey])

  return cachedIcon
}
