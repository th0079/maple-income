import type {
  NoticeListItem,
  NoticeDetailResponse,
  NoticeWithDetail,
  NoticeFetchOptions,
  NoticeFilterResult,
  GameUpdateDiffSpec,
  SaveDiffSpecOptions,
  SaveBatchOptions,
  SaveDiffSpecResult,
  ExportDialogResult,
  SaveBatchResult,
  PatchOptions,
  PatchResult,
  RollbackResult
} from '@shared/types'

export const noticeService = {
  /** 업데이트 공지 목록 조회 */
  getUpdateNotices: (): Promise<NoticeListItem[]> => {
    return window.nexonApi.getUpdateNotices()
  },

  /** 업데이트 공지 상세 본문 조회 */
  getUpdateNoticeDetail: (noticeId: number): Promise<NoticeDetailResponse> => {
    return window.nexonApi.getUpdateNoticeDetail(noticeId)
  },

  /** 일반 공지 목록 조회 */
  getNotices: (): Promise<NoticeListItem[]> => {
    return window.nexonApi.getNotices()
  },

  /** 일반 공지 상세 본문 조회 */
  getNoticeDetail: (noticeId: number): Promise<NoticeDetailResponse> => {
    return window.nexonApi.getNoticeDetail(noticeId)
  },

  /** 최근 업데이트 공지 본문 일괄 수집 */
  fetchRecentUpdateNotices: (options?: NoticeFetchOptions): Promise<NoticeWithDetail[]> => {
    return window.nexonApi.fetchRecentUpdateNotices(options)
  },

  /** 1차 키워드 필터링: 공지의 앱 연관성 판정 */
  filterNoticeRelevance: (
    notice: NoticeListItem,
    contents: string
  ): Promise<NoticeFilterResult> => {
    return window.nexonApi.filterNoticeRelevance(notice, contents)
  },

  /** 단일 공지 2차 정밀 분석: 변경 명세서 추출 */
  analyzeNotice: (notice: NoticeWithDetail): Promise<GameUpdateDiffSpec | null> => {
    return window.nexonApi.analyzeNotice(notice)
  },

  /** 복수 공지 일괄 분석 */
  analyzeNotices: (notices: NoticeWithDetail[]): Promise<GameUpdateDiffSpec[]> => {
    return window.nexonApi.analyzeNotices(notices)
  },

  /** 최근 공지 수집 및 영향도 분석 일괄 실행 */
  fetchAndAnalyzeRecentNotices: (options?: NoticeFetchOptions): Promise<GameUpdateDiffSpec[]> => {
    return window.nexonApi.fetchAndAnalyzeRecentNotices(options)
  },

  /** 변경 명세서 파일 저장 */
  saveDiffSpec: (
    spec: GameUpdateDiffSpec,
    options?: SaveDiffSpecOptions
  ): Promise<SaveDiffSpecResult> => {
    return window.nexonApi.saveDiffSpec(spec, options)
  },

  /** 변경 명세서 다건 일괄 저장 */
  saveDiffSpecsBatch: (
    specs: GameUpdateDiffSpec[],
    options?: SaveBatchOptions
  ): Promise<SaveBatchResult> => {
    return window.nexonApi.saveDiffSpecsBatch(specs, options)
  },

  /** 시스템 저장 대화상자를 통해 변경 명세서 파일 내보내기 */
  exportDiffSpecWithDialog: (spec: GameUpdateDiffSpec): Promise<ExportDialogResult> => {
    return window.nexonApi.exportDiffSpecWithDialog(spec)
  },

  /** 저장된 변경 명세서 JSON 파일 불러오기 */
  loadDiffSpec: (filePath: string): Promise<GameUpdateDiffSpec> => {
    return window.nexonApi.loadDiffSpec(filePath)
  },

  /** 변경 명세서를 실제 데이터에 자동 반영 */
  applyDiffSpec: (spec: GameUpdateDiffSpec, options?: PatchOptions): Promise<PatchResult> => {
    return window.nexonApi.applyDiffSpec(spec, options)
  },

  /** 변경 명세서 파일 경로로부터 직접 패치 반영 */
  applyDiffSpecFile: (filePath: string, options?: PatchOptions): Promise<PatchResult> => {
    return window.nexonApi.applyDiffSpecFile(filePath, options)
  },

  /** 백업 파일로부터 데이터 롤백 복원 */
  rollbackPatch: (backupPath: string, targetPath?: string): Promise<RollbackResult> => {
    return window.nexonApi.rollbackPatch(backupPath, targetPath)
  }
}
