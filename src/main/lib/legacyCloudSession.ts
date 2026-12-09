import { app } from 'electron'
import { existsSync, unlinkSync } from 'node:fs'
import { join } from 'path'
import { createLogger } from './logger'

const logger = createLogger('legacyCloudSession')

/** 예전 클라우드 계정 기능이 남긴 로그인 세션 파일 (액세스·리프레시 토큰이 들어 있다) */
export const LEGACY_CLOUD_SESSION_FILES = ['supabase-auth.json', 'supabase-auth.dev.json'] as const

/** 클라우드 계정 기능을 없앴으므로, 예전 버전에서 로그인해 남은 세션 파일을 지운다 */
export function removeLegacyCloudSession(): void {
  for (const name of LEGACY_CLOUD_SESSION_FILES) {
    const path = join(app.getPath('userData'), name)
    try {
      if (!existsSync(path)) continue
      unlinkSync(path)
      logger.info(`[legacyCloudSession] ${name} 삭제`)
    } catch (error) {
      logger.warn(`[legacyCloudSession] ${name} 삭제 실패:`, error)
    }
  }
}
