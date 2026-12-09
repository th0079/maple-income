import { app } from 'electron'
import { gunzipSync, gzipSync } from 'node:zlib'
import type { SupabaseClient } from '@supabase/supabase-js'
import store from '../store'
import { getSupabaseClient, getCurrentUser, isDevCloudConfigured } from '../services/supabaseClient'
import { applySnapshotData, buildSnapshotFile, parseSnapshotFile } from './snapshotData'
import { writeAutoBackup } from '../lib/autoBackup'
import { assertNotSwitchingProfile } from '../lib/profileSwitch'
import { settleAfterDataReplaced } from '../resetScheduler'
import { isVirtualTimeActive } from '../lib/virtualTime'
import { DEFAULT_PROFILE_ID, type CloudSavedAtResult, type SyncResult } from '@shared/types'
import { getActiveProfileId } from '../lib/profiles'
import { createLogger } from '../lib/logger'

const logger = createLogger('sync')

/**
 * 클라우드 스냅샷은 사용자당 1행이라 계정(계정 전환) 하나만 담을 수 있다. 첫 번째 계정에서만 저장·불러오기를 허용해
 * 다른 계정 데이터로 클라우드를 덮거나 클라우드 데이터를 다른 계정에 불러오지 않게 한다
 */
const NOT_DEFAULT_PROFILE_ERROR = '클라우드 저장·불러오기는 첫 번째 계정에서만 사용할 수 있습니다.'

/** 사용자당 1행으로 전체 데이터를 gzip+base64 스냅샷으로 저장하는 테이블 */
const SNAPSHOT_TABLE = 'user_snapshots'

type SnapshotLookup = { savedAt: string | null } | { error: string }

function encodeSnapshotPayload(value: unknown): string {
  return gzipSync(Buffer.from(JSON.stringify(value), 'utf-8')).toString('base64')
}

function decodeSnapshotPayload(payload: string): unknown {
  return JSON.parse(gunzipSync(Buffer.from(payload, 'base64')).toString('utf-8'))
}

export class SyncEngine {
  /**
   * 로컬 데이터 전체(API 키 제외)를 스냅샷 1행으로 클라우드에 저장 (Push)
   * 요청 1회(upsert)로 저장되므로 중간 실패 시에도 이전 스냅샷이 그대로 유지된다.
   */
  static async uploadLocalToCloud(): Promise<SyncResult> {
    const client = getSupabaseClient()
    const user = await getCurrentUser()

    if (!client || !user) {
      return { success: false, error: '로그인되어 있지 않거나 Supabase 연결이 없습니다.' }
    }

    if (getActiveProfileId() !== DEFAULT_PROFILE_ID) {
      return { success: false, error: NOT_DEFAULT_PROFILE_ERROR }
    }

    if (isVirtualTimeActive()) {
      logger.warn('[SyncEngine] Virtual time is active. Skipping upload to protect cloud data.')
      return { success: true, syncedAt: new Date().toISOString() }
    }

    if (!app.isPackaged && !isDevCloudConfigured()) {
      logger.warn(
        '[SyncEngine] Dev mode active without dedicated dev Supabase. Skipping upload to protect production cloud data.'
      )
      return { success: true, syncedAt: new Date().toISOString() }
    }

    try {
      // 로컬에 캐릭터가 0개인데 클라우드에 데이터가 이미 있는 경우, 덮어쓰기 방지
      if (store.getCharacters().length === 0) {
        const lookup = await SyncEngine.getSnapshotSavedAt(client, user.id)
        if ('error' in lookup) return { success: false, error: lookup.error }
        if (lookup.savedAt) {
          logger.warn(
            '[SyncEngine] Local has 0 characters but cloud has data. Skipping upload to protect cloud data.'
          )
          return {
            success: true,
            skipped: true,
            error: '이 기기에 캐릭터가 없어 클라우드 데이터 보호를 위해 저장하지 않았습니다.'
          }
        }
      }

      // 서버/기기 양쪽에 동일한 "마지막 저장 시간"을 남기기 위해 한 번만 계산한다
      const savedAt = new Date().toISOString()
      const snapshot = buildSnapshotFile(savedAt, { forCloud: true })
      const payload = encodeSnapshotPayload(snapshot)

      const { error } = await client.from(SNAPSHOT_TABLE).upsert({
        user_id: user.id,
        payload,
        format_version: snapshot.formatVersion,
        app_version: snapshot.appVersion,
        payload_bytes: payload.length,
        saved_at: savedAt
      })
      if (error) {
        logger.error('[SyncEngine] snapshot upload error:', error)
        return { success: false, error: `클라우드 저장 실패: ${error.message}` }
      }

      return { success: true, syncedAt: savedAt }
    } catch (err) {
      logger.error('Upload local to cloud failed:', err)
      return {
        success: false,
        error: err instanceof Error ? err.message : '클라우드 업로드 실패'
      }
    }
  }

  /**
   * 클라우드 스냅샷을 로컬로 불러오기 (Pull)
   */
  static async pullCloudToLocal(): Promise<SyncResult> {
    const client = getSupabaseClient()
    const user = await getCurrentUser()

    if (!client || !user) {
      return { success: false, error: '로그인되어 있지 않거나 Supabase 연결이 없습니다.' }
    }

    if (getActiveProfileId() !== DEFAULT_PROFILE_ID) {
      return { success: false, error: NOT_DEFAULT_PROFILE_ERROR }
    }

    if (isVirtualTimeActive()) {
      logger.warn('[SyncEngine] Virtual time is active. Skipping pull to protect test data.')
      return { success: true, syncedAt: new Date().toISOString() }
    }

    if (!app.isPackaged && !isDevCloudConfigured()) {
      logger.warn(
        '[SyncEngine] Dev mode active without dedicated dev Supabase. Skipping pull to isolate dev database.'
      )
      return { success: true, syncedAt: new Date().toISOString() }
    }

    try {
      const { data: row, error } = await client
        .from(SNAPSHOT_TABLE)
        .select('payload, saved_at')
        .eq('user_id', user.id)
        .maybeSingle()
      if (error) {
        logger.error('[SyncEngine] snapshot pull error:', error)
        return { success: false, error: `클라우드 데이터를 불러오지 못했습니다: ${error.message}` }
      }
      if (!row?.payload) {
        return { success: true, skipped: true, error: '클라우드에 저장된 데이터가 없습니다.' }
      }

      let parsed: unknown
      try {
        parsed = decodeSnapshotPayload(row.payload)
      } catch (decodeErr) {
        logger.error('[SyncEngine] snapshot decode error:', decodeErr)
        return { success: false, error: '클라우드 데이터가 손상되어 불러올 수 없습니다.' }
      }
      const validated = parseSnapshotFile(parsed)
      if ('error' in validated) return { success: false, error: validated.error }

      // 다른 경로(백업 가져오기·자동 백업 복원)와 같이: 계정 전환 중이면 거부하고, 덮어쓰기 직전 데이터를
      // 자동 백업에 남긴 뒤(남기지 못하면 덮어쓰지 않는다) 불러온 데이터의 지난 주간 초기화를 결산한다
      assertNotSwitchingProfile()
      writeAutoBackup('restore')
      applySnapshotData(validated.file.data)
      await settleAfterDataReplaced()
      return { success: true, syncedAt: row.saved_at }
    } catch (err) {
      logger.error('Pull cloud to local failed:', err)
      return {
        success: false,
        error: err instanceof Error ? err.message : '클라우드 데이터 가져오기 실패'
      }
    }
  }

  /** 클라우드 스냅샷의 저장 시간 조회 (payload는 내려받지 않는다). 저장 기록이 없으면 null */
  private static async getSnapshotSavedAt(
    client: SupabaseClient,
    userId: string
  ): Promise<SnapshotLookup> {
    const { data, error } = await client
      .from(SNAPSHOT_TABLE)
      .select('saved_at')
      .eq('user_id', userId)
      .maybeSingle()
    if (error) {
      logger.error('[SyncEngine] snapshot lookup error:', error)
      return { error: `클라우드 저장 정보를 확인하지 못했습니다: ${error.message}` }
    }
    return { savedAt: data?.saved_at ?? null }
  }

  /**
   * 클라우드에 마지막으로 저장된 시간 조회. 저장 기록이 없으면 null
   */
  static async getCloudSavedAt(): Promise<CloudSavedAtResult> {
    const client = getSupabaseClient()
    const user = await getCurrentUser()
    if (!client || !user) {
      return {
        success: false,
        savedAt: null,
        error: '로그인되어 있지 않거나 Supabase 연결이 없습니다.'
      }
    }

    const lookup = await SyncEngine.getSnapshotSavedAt(client, user.id)
    if ('error' in lookup) return { success: false, savedAt: null, error: lookup.error }
    return { success: true, savedAt: lookup.savedAt }
  }

  /**
   * 클라우드에 데이터가 이미 존재하는지 확인
   */
  static async checkCloudHasData(): Promise<boolean> {
    const client = getSupabaseClient()
    const user = await getCurrentUser()
    if (!client || !user) return false

    try {
      const lookup = await SyncEngine.getSnapshotSavedAt(client, user.id)
      return !('error' in lookup) && Boolean(lookup.savedAt)
    } catch {
      return false
    }
  }
}
