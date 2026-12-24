import { app } from 'electron'
import type {
  DatedCharacterQuery,
  EnhanceHistoryDayRequest,
  GameUpdateDiffSpec,
  NoticeFetchOptions,
  NoticeListItem,
  NoticeWithDetail,
  OverallRankingQuery,
  PatchOptions,
  PotentialOptionTableQuery,
  SoulPotentialOptionTableQuery,
  SaveBatchOptions,
  SaveDiffSpecOptions,
  UnionRankingQuery,
  ZeroLookQuery
} from '@shared/types'
import {
  getCharacterResource,
  getCharacterSkill,
  getDatedCharacterResource,
  getCachedCharacterResource,
  getItemImage,
  getOuid,
  getOverallRanking,
  getSchedulerCharacterState,
  getUnionRanking,
  lookupCharacter,
  fetchAccountCharacters,
  fetchMapleIdGroups
} from '../lib/nexonClient'
import {
  fetchRecentUpdateNotices,
  getNoticeDetail,
  getNoticeList,
  getUpdateNoticeDetail,
  getUpdateNoticeList
} from '../lib/noticeFetcher'
import { getEventNotices, getNoticeBoard } from '../lib/eventNotices'
import { getEventNoticeImage } from '../lib/eventNoticeImages'
import {
  analyzeNotice,
  analyzeNotices,
  fetchAndAnalyzeRecentNotices,
  filterNoticeRelevance
} from '../lib/impactAnalyzer'
import {
  exportDiffSpecWithDialog,
  loadDiffSpecFromFile,
  saveDiffSpecsBatch,
  saveDiffSpecToFile
} from '../lib/diffSpecExporter'
import { applyDiffSpec, applyDiffSpecFile, rollbackPatch } from '../lib/patchApplier'

import { getEnhanceHistoryDay } from '../lib/enhanceHistoryService'
import { getPotentialOptionTable, getSoulPotentialOptionTable } from '../lib/potentialProbability'
import { maskIdentifiers } from '../lib/nexonIdentifiers'
import { getZeroLook } from '../lib/zeroLook'
import {
  getCachedSkillIconDataUrl,
  prefetchSkillIconDataUrls,
  type SkillIconRequestOptions
} from '../lib/skillIconCache'
import { handleTrusted } from './trustedIpc'
import { readCharacterSpecCache, writeCharacterSpecCache } from '../lib/characterSpecCache'
import { assertDevOnly } from '../lib/devOnly'

type ApiHandlerRegistration = {
  channel: string
  handler: (...args: unknown[]) => Promise<unknown>
}

/** 개발자 모드(DevAdmin) 화면에서만 쓰는 채널 — 공지 분석·변경 명세 저장·패치 적용/롤백 */
export const DEV_ONLY_API_CHANNELS = new Set([
  'api:fetch-recent-update-notices',
  'api:filter-notice-relevance',
  'api:analyze-notice',
  'api:analyze-notices',
  'api:fetch-and-analyze-recent-notices',
  'api:save-diff-spec',
  'api:save-diff-specs-batch',
  'api:export-diff-spec-dialog',
  'api:load-diff-spec',
  'api:apply-diff-spec',
  'api:apply-diff-spec-file',
  'api:rollback-patch'
])

export function registerApiHandlers(): void {
  const handlers: ApiHandlerRegistration[] = [
    {
      channel: 'api:get-account-characters',
      handler: () => fetchAccountCharacters()
    },
    {
      channel: 'api:get-maple-id-groups',
      handler: (force) => fetchMapleIdGroups(force === true)
    },
    {
      channel: 'api:lookup-character',
      handler: (characterName) => lookupCharacter(characterName as string)
    },
    {
      channel: 'api:get-character-equipment',
      handler: (ocid) => getCachedCharacterResource('character/item-equipment', ocid as string)
    },
    // 착용 장비 확인의 캐시·뷰티·안드로이드·펫 탭 (탭을 열 때만 부른다)
    {
      channel: 'api:get-character-cashitem-equipment',
      handler: (ocid) => getCachedCharacterResource('character/cashitem-equipment', ocid as string)
    },
    {
      channel: 'api:get-character-beauty-equipment',
      handler: (ocid) => getCachedCharacterResource('character/beauty-equipment', ocid as string)
    },
    {
      channel: 'api:get-character-android-equipment',
      handler: (ocid) => getCachedCharacterResource('character/android-equipment', ocid as string)
    },
    {
      channel: 'api:get-character-pet-equipment',
      handler: (ocid) => getCachedCharacterResource('character/pet-equipment', ocid as string)
    },
    // 캐릭터 스펙 마지막 조회 결과 (API 점검 중에 대신 보여 준다, 30일 지나면 버림)
    {
      channel: 'api:get-character-spec-cache',
      handler: (characterId) => readCharacterSpecCache(characterId)
    },
    {
      channel: 'api:set-character-spec-cache',
      handler: (characterId, data) => writeCharacterSpecCache(characterId, data)
    },
    { channel: 'api:get-item-image', handler: (itemName) => getItemImage(itemName as string) },
    {
      channel: 'api:get-potential-option-table',
      handler: (query) => getPotentialOptionTable(query as PotentialOptionTableQuery)
    },
    {
      channel: 'api:get-soul-potential-option-table',
      handler: (query) => getSoulPotentialOptionTable(query as SoulPotentialOptionTableQuery)
    },
    {
      channel: 'api:get-character-stat',
      handler: (ocid) => getCharacterResource('character/stat', ocid as string)
    },
    {
      channel: 'api:get-character-stat-by-date',
      handler: (params) =>
        getDatedCharacterResource('character/stat', params as DatedCharacterQuery)
    },
    {
      channel: 'api:get-character-basic',
      handler: (ocid) => getCharacterResource('character/basic', ocid as string)
    },
    {
      channel: 'api:get-character-basic-by-date',
      handler: (params) =>
        getDatedCharacterResource('character/basic', params as DatedCharacterQuery)
    },
    // 제로의 알파·베타 이미지 (캐릭터 새로고침 뒤 뒤편에서 부른다)
    { channel: 'api:get-zero-look', handler: (query) => getZeroLook(query as ZeroLookQuery) },
    {
      channel: 'api:get-character-popularity',
      handler: (ocid) => getCharacterResource('character/popularity', ocid as string)
    },
    {
      channel: 'api:get-overall-ranking',
      handler: (params) => getOverallRanking(params as OverallRankingQuery)
    },
    {
      channel: 'api:get-class-ranking',
      handler: (params) => getOverallRanking(params as OverallRankingQuery)
    },
    {
      channel: 'api:get-hexa-matrix',
      handler: (ocid) => getCharacterResource('character/hexamatrix', ocid as string)
    },
    {
      channel: 'api:get-hexa-matrix-stat',
      handler: (ocid) => getCharacterResource('character/hexamatrix-stat', ocid as string)
    },
    {
      channel: 'api:get-symbol-equipment',
      handler: (ocid) => getCharacterResource('character/symbol-equipment', ocid as string)
    },
    {
      channel: 'api:get-symbol-equipment-by-date',
      handler: (params) =>
        getDatedCharacterResource('character/symbol-equipment', params as DatedCharacterQuery)
    },
    {
      channel: 'api:get-union',
      handler: (ocid) => getCharacterResource('user/union', ocid as string)
    },
    {
      channel: 'api:get-union-by-date',
      handler: (params) => getDatedCharacterResource('user/union', params as DatedCharacterQuery)
    },
    {
      channel: 'api:get-union-artifact',
      handler: (ocid) => getCharacterResource('user/union-artifact', ocid as string)
    },
    {
      channel: 'api:get-union-champion',
      handler: (ocid) => getCharacterResource('user/union-champion', ocid as string)
    },
    {
      channel: 'api:get-union-raider',
      handler: (ocid) => getCharacterResource('user/union-raider', ocid as string)
    },
    {
      channel: 'api:get-union-ranking',
      handler: (params) => getUnionRanking(params as UnionRankingQuery)
    },
    {
      channel: 'api:get-ability',
      handler: (ocid) => getCharacterResource('character/ability', ocid as string)
    },
    {
      channel: 'api:get-set-effect',
      handler: (ocid) => getCharacterResource('character/set-effect', ocid as string)
    },
    {
      channel: 'api:get-other-stat',
      handler: (ocid) => getCharacterResource('character/other-stat', ocid as string)
    },
    {
      channel: 'api:get-link-skill',
      handler: (ocid) => getCharacterResource('character/link-skill', ocid as string)
    },
    {
      channel: 'api:get-v-matrix',
      handler: (ocid) => getCharacterResource('character/vmatrix', ocid as string)
    },
    {
      channel: 'api:get-enhance-history-day',
      handler: (request) => getEnhanceHistoryDay(request as EnhanceHistoryDayRequest)
    },
    { channel: 'api:get-ouid', handler: () => getOuid() },
    { channel: 'api:get-character-skill', handler: (ocid) => getCharacterSkill(ocid as string) },
    {
      channel: 'api:get-cached-skill-icon',
      handler: (icon, options) =>
        getCachedSkillIconDataUrl(icon as string, options as SkillIconRequestOptions | undefined)
    },
    {
      channel: 'api:prefetch-skill-icons',
      handler: (icons, options) =>
        prefetchSkillIconDataUrls(
          Array.isArray(icons) ? (icons as string[]) : [],
          options as SkillIconRequestOptions | undefined
        )
    },
    {
      channel: 'api:get-scheduler-character-state',
      handler: (ocid, date) =>
        getSchedulerCharacterState(ocid as string, date as string | undefined)
    },
    { channel: 'api:get-update-notices', handler: () => getUpdateNoticeList() },
    {
      channel: 'api:get-update-notice-detail',
      handler: (noticeId) => getUpdateNoticeDetail(noticeId as number)
    },
    { channel: 'api:get-notices', handler: () => getNoticeList() },
    {
      channel: 'api:get-notice-detail',
      handler: (noticeId) => getNoticeDetail(noticeId as number)
    },
    // 이벤트 페이지·썬데이 메이플 상단 공지 (진행 중 이벤트 공지, 실패해도 팝업 없음)
    {
      channel: 'api:get-event-notices',
      handler: (force) => getEventNotices(force === true)
    },
    // 이벤트 페이지 공지 · 업데이트 · 캐시샵 탭
    {
      channel: 'api:get-notice-board',
      handler: (kind, force) => getNoticeBoard(kind, force === true)
    },
    // 이벤트 썸네일 (본문 첫 이미지 맨 위, 파일 저장본 우선)
    {
      channel: 'api:get-event-notice-image',
      handler: (noticeId) => getEventNoticeImage(noticeId)
    },
    {
      channel: 'api:fetch-recent-update-notices',
      handler: (options) => fetchRecentUpdateNotices(options as NoticeFetchOptions | undefined)
    },
    {
      channel: 'api:filter-notice-relevance',
      handler: async (notice, contents) =>
        filterNoticeRelevance(notice as NoticeListItem, contents as string)
    },
    {
      channel: 'api:analyze-notice',
      handler: async (notice) => analyzeNotice(notice as NoticeWithDetail)
    },
    {
      channel: 'api:analyze-notices',
      handler: async (notices) => analyzeNotices(notices as NoticeWithDetail[])
    },
    {
      channel: 'api:fetch-and-analyze-recent-notices',
      handler: (options) => fetchAndAnalyzeRecentNotices(options as NoticeFetchOptions | undefined)
    },
    {
      channel: 'api:save-diff-spec',
      handler: (spec, options) =>
        saveDiffSpecToFile(spec as GameUpdateDiffSpec, options as SaveDiffSpecOptions | undefined)
    },
    {
      channel: 'api:save-diff-specs-batch',
      handler: (specs, options) =>
        saveDiffSpecsBatch(specs as GameUpdateDiffSpec[], options as SaveBatchOptions | undefined)
    },
    {
      channel: 'api:export-diff-spec-dialog',
      handler: (spec) => exportDiffSpecWithDialog(spec as GameUpdateDiffSpec)
    },
    {
      channel: 'api:load-diff-spec',
      handler: (filePath) => loadDiffSpecFromFile(filePath as string)
    },
    {
      channel: 'api:apply-diff-spec',
      handler: (spec, options) =>
        applyDiffSpec(spec as GameUpdateDiffSpec, options as PatchOptions | undefined)
    },
    {
      channel: 'api:apply-diff-spec-file',
      handler: (filePath, options) =>
        applyDiffSpecFile(filePath as string, options as PatchOptions | undefined)
    },
    {
      channel: 'api:rollback-patch',
      handler: (backupPath, targetPath) =>
        rollbackPatch(backupPath as string, targetPath as string | undefined)
    }
  ]

  for (const { channel, handler } of handlers) {
    const devOnly = DEV_ONLY_API_CHANNELS.has(channel)
    // 응답의 ocid·ouid는 대리 값으로 바꿔 보낸다 (Renderer가 보낸 대리 값은 nexonClient가 원문으로 되돌린다)
    handleTrusted(channel, async (_event, ...args) => {
      // 공지 분석·패치 적용은 개발자 모드 화면 전용이다 — 설치판에서는 파일을 덮어쓰는 IPC를 열어 두지 않는다
      if (devOnly) assertDevOnly(app.isPackaged, channel)
      return maskIdentifiers(await handler(...args))
    })
  }
}
