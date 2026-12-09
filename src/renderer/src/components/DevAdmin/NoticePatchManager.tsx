import React, { useState } from 'react'
import {
  Download,
  ExternalLink,
  FileCheck2,
  FileCode,
  FileUp,
  History,
  Play,
  RefreshCw,
  Search,
  Sparkles
} from 'lucide-react'
import type { GameUpdateDiffSpec, PatchOptions, PatchResult, RollbackResult } from '@shared/types'
import { noticeService } from '../../services/noticeService'
import { useNoticeStore } from '../../stores/noticeStore'
import { toKoreanAmount } from '../../utils/koreanNumber'

export default function NoticePatchManager(): React.JSX.Element {
  const pushNotice = useNoticeStore((state) => state.pushNotice)

  // 공지 조회 옵션
  const [maxCount, setMaxCount] = useState<number>(10)
  const [noticeType, setNoticeType] = useState<'update' | 'general' | 'all'>('update')
  const [sinceDate, setSinceDate] = useState<string>('')
  const [targetNoticeId, setTargetNoticeId] = useState<string>('')
  const [isLoading, setIsLoading] = useState<boolean>(false)
  const [filterMode, setFilterMode] = useState<'all' | 'pending' | 'upToDate'>('all')

  // 분석 결과 상태
  const [diffSpecs, setDiffSpecs] = useState<GameUpdateDiffSpec[]>([])
  const [selectedSpec, setSelectedSpec] = useState<GameUpdateDiffSpec | null>(null)

  // 패치 결과 상태
  const [patchResult, setPatchResult] = useState<PatchResult | null>(null)
  const [isPatching, setIsPatching] = useState<boolean>(false)
  const [lastBackupPath, setLastBackupPath] = useState<string>('')
  const [rollbackInputPath, setRollbackInputPath] = useState<string>('')
  const [rollbackResult, setRollbackResult] = useState<RollbackResult | null>(null)

  // 1. 공지 수집 및 분석 실행
  const handleFetchAndAnalyze = async (): Promise<void> => {
    setIsLoading(true)
    setPatchResult(null)
    try {
      const options: {
        maxCount?: number
        sinceDate?: string
        sinceNoticeId?: number
        noticeType?: 'update' | 'general' | 'all'
      } = {
        maxCount,
        noticeType
      }
      if (sinceDate.trim()) options.sinceDate = sinceDate.trim()
      if (targetNoticeId.trim() && !Number.isNaN(Number(targetNoticeId))) {
        options.sinceNoticeId = Number(targetNoticeId) - 1
      }

      const specs = await noticeService.fetchAndAnalyzeRecentNotices(options)
      setDiffSpecs(specs)

      if (specs.length === 0) {
        pushNotice('영향도 있는 업데이트 공지가 발견되지 않았습니다.', 'info')
      } else {
        pushNotice(`영향도 있는 공지 ${specs.length}건이 분석되었습니다.`, 'info')
        setSelectedSpec(specs[0])
      }
    } catch (err) {
      pushNotice(`공지 수집/분석 실패: ${(err as Error).message}`, 'error')
    } finally {
      setIsLoading(false)
    }
  }

  // 2. 샘플 데이터로 테스트
  const handleLoadSample = (): void => {
    const sample: GameUpdateDiffSpec = {
      noticeId: 99999,
      noticeTitle: '[업데이트] 2026년 10월 보스 결정석 리워드 개편 안내 (샘플)',
      noticeDate: new Date().toISOString().slice(0, 10),
      noticeUrl: 'https://maplestory.nexon.com/News/Notice/99999',
      generatedAt: new Date().toISOString(),
      matchedCategories: ['boss_price', 'boss_drop'],
      changes: [
        {
          category: 'boss_price',
          action: 'update',
          target: { name: '스우', difficulty: '노멀' },
          currentValue: 8350000,
          newValue: 9000000,
          reason: '결정석 판매 가격 상향 조정'
        },
        {
          category: 'boss_price',
          action: 'update',
          target: { name: '가디언 엔젤 슬라임', difficulty: '노멀' },
          currentValue: 12700000,
          newValue: 15000000,
          reason: '결정석 판매 가격 상향 조정'
        },
        {
          category: 'boss_price',
          action: 'update',
          target: { name: '검은 마법사', difficulty: '익스트림' },
          currentValue: 8740000000,
          newValue: 5680000000,
          reason: '결정석 판매 가격 조정'
        }
      ],
      summary: '감지된 변경점: 3건 (스우(노멀), 가디언 엔젤 슬라임(노멀), 검은 마법사(익스트림))'
    }

    setDiffSpecs([sample])
    setSelectedSpec(sample)
    pushNotice('샘플 DiffSpec이 로드되었습니다.', 'info')
  }

  // 3. 파일에서 DiffSpec 불러오기
  const handleLoadFromFile = (): void => {
    const input = document.createElement('input')
    input.type = 'file'
    input.accept = '.json'
    input.onchange = async (e): Promise<void> => {
      const file = (e.target as HTMLInputElement).files?.[0]
      if (!file) return

      try {
        const text = await file.text()
        const parsed = JSON.parse(text)
        // 단일 객체 또는 합본 배열 대응
        const specs: GameUpdateDiffSpec[] = Array.isArray(parsed)
          ? parsed
          : parsed.specs
            ? parsed.specs
            : [parsed]
        setDiffSpecs(specs)
        setSelectedSpec(specs[0] || null)
        pushNotice(`파일에서 ${specs.length}건의 명세서를 불러왔습니다.`, 'info')
      } catch (err) {
        pushNotice(`파일 파싱 실패: ${(err as Error).message}`, 'error')
      }
    }
    input.click()
  }

  // 4. DiffSpec 파일로 내보내기
  const handleExportDialog = async (spec: GameUpdateDiffSpec): Promise<void> => {
    try {
      const result = await noticeService.exportDiffSpecWithDialog(spec)
      if (!result.canceled && result.filePath) {
        pushNotice(`변경 명세서 저장 완료: ${result.filePath}`, 'info')
      }
    } catch (err) {
      pushNotice(`파일 내보내기 실패: ${(err as Error).message}`, 'error')
    }
  }

  // 5. 패치 적용 (Dry-Run 또는 실제 적용)
  const handleApplyPatch = async (spec: GameUpdateDiffSpec, dryRun: boolean): Promise<void> => {
    setIsPatching(true)
    setPatchResult(null)
    try {
      const options: PatchOptions = { dryRun, createBackup: true }
      const res = await noticeService.applyDiffSpec(spec, options)
      setPatchResult(res)

      if (res.backupPath) {
        setLastBackupPath(res.backupPath)
        setRollbackInputPath(res.backupPath)
      }

      if (res.success) {
        pushNotice(
          dryRun
            ? '시뮬레이션 완료: 변경 대상 항목을 확인하세요.'
            : '패치가 성공적으로 적용되었습니다!',
          'info'
        )
      } else {
        pushNotice(
          `패치 완료 (${res.appliedCount}건 적용, ${res.failedCount}건 실패)`,
          res.failedCount > 0 ? 'error' : 'info'
        )
      }
    } catch (err) {
      pushNotice(`패치 실행 실패: ${(err as Error).message}`, 'error')
    } finally {
      setIsPatching(false)
    }
  }

  // 6. 롤백 실행
  const handleRollback = async (): Promise<void> => {
    if (!rollbackInputPath.trim()) {
      pushNotice('복원할 백업 파일 경로를 입력하세요.', 'error')
      return
    }

    try {
      const res = await noticeService.rollbackPatch(rollbackInputPath.trim())
      setRollbackResult(res)
      pushNotice('백업 파일로부터 데이터가 성공적으로 복원되었습니다.', 'info')
    } catch (err) {
      pushNotice(`롤백 실패: ${(err as Error).message}`, 'error')
    }
  }

  return (
    <div className="space-y-6">
      {/* ── 1. 수집 및 제어 패널 ── */}
      <div className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm dark:border-gray-700/80 dark:bg-gray-800">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-gray-100 pb-4 dark:border-gray-700">
          <div>
            <h2 className="text-base font-bold text-gray-900 dark:text-gray-100 flex items-center gap-2">
              <Sparkles size={18} className="text-violet-500" />
              업데이트 공지 자동 수집 & 영향도 분석
            </h2>
            <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
              넥슨 오픈 API 공지사항을 수집하고 앱 데이터(결정석 가격 등)에 영향을 주는 변경점을
              자동으로 추출합니다.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleLoadSample}
              className="inline-flex items-center gap-1.5 rounded-xl border border-gray-200 bg-gray-50 px-3 py-1.5 text-xs font-semibold text-gray-700 hover:bg-gray-100 dark:border-gray-600 dark:bg-gray-700 dark:text-gray-200 dark:hover:bg-gray-600 cursor-pointer"
            >
              <FileCode size={14} />
              샘플 데이터 로드
            </button>
            <button
              type="button"
              onClick={handleLoadFromFile}
              className="inline-flex items-center gap-1.5 rounded-xl border border-gray-200 bg-gray-50 px-3 py-1.5 text-xs font-semibold text-gray-700 hover:bg-gray-100 dark:border-gray-600 dark:bg-gray-700 dark:text-gray-200 dark:hover:bg-gray-600 cursor-pointer"
            >
              <FileUp size={14} />
              JSON 불러오기
            </button>
          </div>
        </div>

        {/* 필터 입력란 */}
        <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          <div>
            <label className="block text-xs font-semibold text-gray-600 dark:text-gray-400 mb-1">
              공지 유형
            </label>
            <select
              value={noticeType}
              onChange={(e) => setNoticeType(e.target.value as 'update' | 'general' | 'all')}
              className="w-full rounded-xl border border-gray-200 bg-white px-3 py-2 text-xs text-gray-800 shadow-sm focus:border-violet-500 focus:outline-none dark:border-gray-700 dark:bg-gray-900 dark:text-gray-200"
            >
              <option value="update">클라이언트 업데이트 (notice-update)</option>
              <option value="general">일반 및 점검 공지 (notice)</option>
              <option value="all">전체 공지 (모두 수집)</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-gray-600 dark:text-gray-400 mb-1">
              최대 수집 개수
            </label>
            <select
              value={maxCount}
              onChange={(e) => setMaxCount(Number(e.target.value))}
              className="w-full rounded-xl border border-gray-200 bg-white px-3 py-2 text-xs text-gray-800 shadow-sm focus:border-violet-500 focus:outline-none dark:border-gray-700 dark:bg-gray-900 dark:text-gray-200"
            >
              <option value={5}>최신 5개</option>
              <option value={10}>최신 10개</option>
              <option value={20}>최신 20개</option>
              <option value={50}>최신 50개</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-gray-600 dark:text-gray-400 mb-1">
              기준 일자 이후
            </label>
            <input
              type="date"
              value={sinceDate}
              onChange={(e) => setSinceDate(e.target.value)}
              className="w-full rounded-xl border border-gray-200 bg-white px-3 py-2 text-xs text-gray-800 shadow-sm focus:border-violet-500 focus:outline-none dark:border-gray-700 dark:bg-gray-900 dark:text-gray-200"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-gray-600 dark:text-gray-400 mb-1">
              특정 공지 ID (선택)
            </label>
            <input
              type="text"
              placeholder="예: 813"
              value={targetNoticeId}
              onChange={(e) => setTargetNoticeId(e.target.value)}
              className="w-full rounded-xl border border-gray-200 bg-white px-3 py-2 text-xs text-gray-800 shadow-sm focus:border-violet-500 focus:outline-none dark:border-gray-700 dark:bg-gray-900 dark:text-gray-200"
            />
          </div>

          <div className="flex items-end">
            <button
              type="button"
              disabled={isLoading}
              onClick={handleFetchAndAnalyze}
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-violet-600 to-indigo-600 py-2.5 px-4 text-xs font-bold text-white shadow-md shadow-violet-500/25 transition hover:from-violet-500 hover:to-indigo-500 disabled:opacity-50 cursor-pointer"
            >
              {isLoading ? (
                <>
                  <RefreshCw size={14} className="animate-spin" />
                  수집 및 분석 중...
                </>
              ) : (
                <>
                  <Search size={14} />
                  공지 수집 및 분석 실행
                </>
              )}
            </button>
          </div>
        </div>
      </div>

      {/* ── 2. 분석 결과 목록 및 상세 뷰어 ── */}
      {diffSpecs.length > 0 && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* 좌측 공지 목록 (4열) */}
          <div className="lg:col-span-4 space-y-3">
            <div className="flex items-center justify-between text-xs font-bold text-gray-500 dark:text-gray-400 px-1">
              <span>감지된 공지 ({diffSpecs.length}건)</span>
              <span>DiffSpec</span>
            </div>

            <div className="space-y-2 max-h-[600px] overflow-y-auto pr-1">
              {diffSpecs.map((spec) => {
                const isSelected = selectedSpec?.noticeId === spec.noticeId
                const pendingPriceCount = spec.changes.filter(
                  (c) => c.category === 'boss_price' && !c.isUpToDate
                ).length
                const upToDatePriceCount = spec.changes.filter(
                  (c) => c.category === 'boss_price' && c.isUpToDate
                ).length

                return (
                  <button
                    key={spec.noticeId}
                    type="button"
                    onClick={() => {
                      setSelectedSpec(spec)
                      setPatchResult(null)
                    }}
                    className={`w-full text-left p-3.5 rounded-2xl border transition-all cursor-pointer ${
                      isSelected
                        ? 'border-violet-500 bg-violet-50/50 shadow-sm dark:border-violet-500/80 dark:bg-violet-950/30'
                        : 'border-gray-200 bg-white hover:border-gray-300 dark:border-gray-700/80 dark:bg-gray-800 dark:hover:border-gray-600'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 mb-1.5">
                      <span className="text-[10px] font-bold text-violet-600 dark:text-violet-400 bg-violet-100 dark:bg-violet-900/50 px-2 py-0.5 rounded-full">
                        #{spec.noticeId}
                      </span>
                      <span className="text-[11px] text-gray-400 dark:text-gray-500">
                        {spec.noticeDate ? spec.noticeDate.slice(0, 10) : ''}
                      </span>
                    </div>

                    <h4 className="text-xs font-bold text-gray-900 dark:text-gray-100 line-clamp-2 mb-2">
                      {spec.noticeTitle}
                    </h4>

                    <div className="flex flex-wrap items-center gap-1.5 mb-1.5">
                      {spec.matchedCategories.map((cat) => (
                        <span
                          key={cat}
                          className="text-[9px] font-semibold px-1.5 py-0.5 rounded bg-gray-100 text-gray-600 dark:bg-gray-700 dark:text-gray-300"
                        >
                          {cat}
                        </span>
                      ))}
                    </div>

                    <div className="flex items-center justify-between pt-1 border-t border-gray-100 dark:border-gray-700/50">
                      {pendingPriceCount > 0 ? (
                        <span className="text-[10px] font-bold text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/50 px-1.5 py-0.5 rounded">
                          갱신 필요 {pendingPriceCount}건
                        </span>
                      ) : upToDatePriceCount > 0 ? (
                        <span className="text-[10px] font-bold text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/50 px-1.5 py-0.5 rounded">
                          앱과 일치 ({upToDatePriceCount}건)
                        </span>
                      ) : (
                        <span className="text-[10px] font-medium text-gray-400">
                          스펙 변경 {spec.changes.length}건
                        </span>
                      )}
                      <span className="text-[10px] text-gray-400">총 {spec.changes.length}건</span>
                    </div>
                  </button>
                )
              })}
            </div>
          </div>

          {/* 우측 공지 상세 및 패치 적용기 (8열) */}
          {selectedSpec && (
            <div className="lg:col-span-8 rounded-2xl border border-gray-200 bg-white p-5 shadow-sm dark:border-gray-700/80 dark:bg-gray-800 space-y-5">
              {/* 상세 헤더 */}
              <div className="border-b border-gray-100 pb-4 dark:border-gray-700">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                  <span className="text-xs font-bold text-violet-600 dark:text-violet-400">
                    공지 ID #{selectedSpec.noticeId} ({selectedSpec.noticeDate})
                  </span>
                  {selectedSpec.noticeUrl && (
                    <a
                      href={selectedSpec.noticeUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-xs text-gray-400 hover:text-violet-600 dark:hover:text-violet-400"
                    >
                      공식 공지 보기 <ExternalLink size={12} />
                    </a>
                  )}
                </div>
                <h3 className="text-base font-extrabold text-gray-900 dark:text-gray-100">
                  {selectedSpec.noticeTitle}
                </h3>
                <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
                  {selectedSpec.summary}
                </p>
              </div>

              {/* 변경 내역 필터 탭 & 테이블 */}
              <div>
                {(() => {
                  const pendingChanges = selectedSpec.changes.filter(
                    (c) => c.category === 'boss_price' && !c.isUpToDate
                  )
                  const upToDateChanges = selectedSpec.changes.filter(
                    (c) => c.category === 'boss_price' && c.isUpToDate
                  )

                  const displayedChanges = selectedSpec.changes.filter((c) => {
                    if (filterMode === 'pending')
                      return c.category === 'boss_price' && !c.isUpToDate
                    if (filterMode === 'upToDate')
                      return c.category === 'boss_price' && c.isUpToDate
                    return true
                  })

                  return (
                    <div className="space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-1 bg-gray-100 p-1 rounded-xl dark:bg-gray-700/50 text-[11px] font-bold">
                          <button
                            type="button"
                            onClick={() => setFilterMode('all')}
                            className={`px-2.5 py-1 rounded-lg transition-colors cursor-pointer ${
                              filterMode === 'all'
                                ? 'bg-white text-gray-900 shadow-xs dark:bg-gray-800 dark:text-gray-100'
                                : 'text-gray-500 hover:text-gray-700 dark:text-gray-400'
                            }`}
                          >
                            전체 ({selectedSpec.changes.length})
                          </button>
                          <button
                            type="button"
                            onClick={() => setFilterMode('pending')}
                            className={`px-2.5 py-1 rounded-lg transition-colors cursor-pointer ${
                              filterMode === 'pending'
                                ? 'bg-white text-amber-600 shadow-xs dark:bg-gray-800 dark:text-amber-400'
                                : 'text-gray-500 hover:text-gray-700 dark:text-gray-400'
                            }`}
                          >
                            갱신 필요 ({pendingChanges.length})
                          </button>
                          <button
                            type="button"
                            onClick={() => setFilterMode('upToDate')}
                            className={`px-2.5 py-1 rounded-lg transition-colors cursor-pointer ${
                              filterMode === 'upToDate'
                                ? 'bg-white text-emerald-600 shadow-xs dark:bg-gray-800 dark:text-emerald-400'
                                : 'text-gray-500 hover:text-gray-700 dark:text-gray-400'
                            }`}
                          >
                            이미 일치 ({upToDateChanges.length})
                          </button>
                        </div>

                        <span className="text-[11px] font-normal text-gray-400">
                          * boss_price 항목은 boss_data.json에 자동 반영 가능
                        </span>
                      </div>

                      {/* 이미 100% 일치 시 안내 배너 */}
                      {upToDateChanges.length > 0 && pendingChanges.length === 0 && (
                        <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3 text-xs text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300">
                          ✨ 공지에 기재된 결정석 변경 가격({upToDateChanges.length}건)이 현재 앱
                          데이터와 100% 일치하여 별도 패치가 필요하지 않습니다.
                        </div>
                      )}

                      {displayedChanges.length === 0 ? (
                        <div className="rounded-xl border border-dashed border-gray-200 p-6 text-center text-xs text-gray-400 dark:border-gray-700">
                          선택한 필터 조건에 해당하는 항목이 없습니다.
                        </div>
                      ) : (
                        <div className="overflow-x-auto rounded-xl border border-gray-200 dark:border-gray-700">
                          <table className="w-full text-left text-xs">
                            <thead className="bg-gray-50 text-[11px] font-bold text-gray-600 dark:bg-gray-900/60 dark:text-gray-300 border-b border-gray-200 dark:border-gray-700">
                              <tr>
                                <th className="py-2.5 px-3">카테고리</th>
                                <th className="py-2.5 px-3">대상 보스</th>
                                <th className="py-2.5 px-3">난이도</th>
                                <th className="py-2.5 px-3">공지 이전 가격</th>
                                <th className="py-2.5 px-3">공지 변경 가격</th>
                                <th className="py-2.5 px-3">현재 앱 데이터</th>
                                <th className="py-2.5 px-3">상태</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-gray-100 dark:divide-gray-700/60">
                              {displayedChanges.map((c, idx) => {
                                const noticeOldVal =
                                  typeof c.oldPriceInNotice === 'number' ? c.oldPriceInNotice : null
                                const noticeNewVal =
                                  typeof c.newValue === 'number' ? c.newValue : null
                                const appVal =
                                  typeof c.currentValue === 'number' ? c.currentValue : null

                                return (
                                  <tr
                                    key={idx}
                                    className="hover:bg-gray-50/50 dark:hover:bg-gray-700/30"
                                  >
                                    <td className="py-2.5 px-3 font-semibold text-gray-500">
                                      {c.category}
                                    </td>
                                    <td className="py-2.5 px-3 font-bold text-gray-900 dark:text-gray-100">
                                      {c.target.name}
                                    </td>
                                    <td className="py-2.5 px-3 font-semibold text-violet-600 dark:text-violet-400">
                                      {c.target.difficulty || '-'}
                                    </td>
                                    <td className="py-2.5 px-3 text-gray-400">
                                      {noticeOldVal !== null
                                        ? `${toKoreanAmount(noticeOldVal)} 메소`
                                        : '-'}
                                    </td>
                                    <td className="py-2.5 px-3 font-bold text-gray-900 dark:text-gray-100">
                                      {noticeNewVal !== null
                                        ? `${toKoreanAmount(noticeNewVal)} 메소`
                                        : c.newValue}
                                    </td>
                                    <td className="py-2.5 px-3 font-semibold text-gray-600 dark:text-gray-300">
                                      {appVal !== null ? `${toKoreanAmount(appVal)} 메소` : '-'}
                                    </td>
                                    <td className="py-2.5 px-3">
                                      {c.category === 'boss_price' ? (
                                        c.isUpToDate ? (
                                          <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300">
                                            일치 (최신)
                                          </span>
                                        ) : (
                                          <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300">
                                            갱신 대상
                                          </span>
                                        )
                                      ) : (
                                        <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-medium bg-gray-100 text-gray-600 dark:bg-gray-700 dark:text-gray-300">
                                          검토 필요
                                        </span>
                                      )}
                                    </td>
                                  </tr>
                                )
                              })}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </div>
                  )
                })()}
              </div>

              {/* 액션 툴바 */}
              <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-gray-100 dark:border-gray-700">
                <button
                  type="button"
                  onClick={() => handleExportDialog(selectedSpec)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-gray-200 bg-white px-3.5 py-2 text-xs font-semibold text-gray-700 hover:bg-gray-50 dark:border-gray-600 dark:bg-gray-700 dark:text-gray-200 dark:hover:bg-gray-600 cursor-pointer"
                >
                  <Download size={14} />
                  명세서 파일 내보내기 (JSON)
                </button>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={isPatching}
                    onClick={() => handleApplyPatch(selectedSpec, true)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-violet-200 bg-violet-50 px-3.5 py-2 text-xs font-bold text-violet-700 hover:bg-violet-100 dark:border-violet-700 dark:bg-violet-950/60 dark:text-violet-300 dark:hover:bg-violet-900/60 cursor-pointer disabled:opacity-50"
                  >
                    <Play size={13} />
                    시뮬레이션 (Dry-Run)
                  </button>

                  <button
                    type="button"
                    disabled={isPatching || selectedSpec.changes.length === 0}
                    onClick={() => handleApplyPatch(selectedSpec, false)}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-violet-600 px-4 py-2 text-xs font-bold text-white shadow hover:bg-violet-500 cursor-pointer disabled:opacity-50"
                  >
                    <FileCheck2 size={14} />
                    {isPatching ? '패치 적용 중...' : '실제 데이터에 패치 적용'}
                  </button>
                </div>
              </div>

              {/* 패치 실행 결과 배너 */}
              {patchResult && (
                <div
                  className={`rounded-2xl border p-4 text-xs space-y-2 ${
                    patchResult.success
                      ? 'border-emerald-200 bg-emerald-50/70 text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200'
                      : 'border-amber-200 bg-amber-50/70 text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200'
                  }`}
                >
                  <div className="flex items-center justify-between font-bold">
                    <span>{patchResult.message}</span>
                    <span>
                      적용 {patchResult.appliedCount}건 / 스킵 {patchResult.skippedCount}건 / 실패{' '}
                      {patchResult.failedCount}건
                    </span>
                  </div>

                  {patchResult.backupPath && (
                    <div className="text-[11px] text-gray-500 dark:text-gray-400">
                      💾 자동 백업 생성: {patchResult.backupPath}
                    </div>
                  )}

                  <div className="space-y-1 pt-1">
                    {patchResult.details.map((d, i) => (
                      <div key={i} className="flex items-center gap-2">
                        <span
                          className={`font-bold px-1.5 py-0.2 rounded text-[10px] ${
                            d.status === 'applied'
                              ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900 dark:text-emerald-300'
                              : d.status === 'skipped'
                                ? 'bg-gray-100 text-gray-600 dark:bg-gray-700 dark:text-gray-300'
                                : 'bg-red-100 text-red-700 dark:bg-red-900 dark:text-red-300'
                          }`}
                        >
                          {d.status}
                        </span>
                        <span>{d.message}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* ── 3. 백업 및 롤백 제어 패널 ── */}
      <div className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm dark:border-gray-700/80 dark:bg-gray-800">
        <h3 className="text-sm font-bold text-gray-900 dark:text-gray-100 flex items-center gap-2 mb-2">
          <History size={16} className="text-gray-400" />
          데이터 백업 및 롤백 복원
        </h3>
        <p className="text-xs text-gray-500 dark:text-gray-400 mb-3">
          패치 적용 시 자동 생성된 백업 파일로부터 원본 boss_data.json을 복원할 수 있습니다.
        </p>

        <div className="flex flex-col sm:flex-row items-center gap-3">
          <input
            type="text"
            placeholder="백업 파일 경로 (예: updates/backups/boss_data_backup_...json)"
            value={rollbackInputPath}
            onChange={(e) => setRollbackInputPath(e.target.value)}
            className="flex-1 rounded-xl border border-gray-200 bg-white px-3 py-2 text-xs text-gray-800 shadow-sm focus:border-violet-500 focus:outline-none dark:border-gray-700 dark:bg-gray-900 dark:text-gray-200"
          />

          {lastBackupPath && (
            <button
              type="button"
              onClick={() => setRollbackInputPath(lastBackupPath)}
              className="text-xs text-violet-600 hover:underline shrink-0 cursor-pointer"
            >
              최근 백업 불러오기
            </button>
          )}

          <button
            type="button"
            onClick={handleRollback}
            className="inline-flex items-center gap-1.5 rounded-xl border border-red-200 bg-red-50 px-4 py-2 text-xs font-bold text-red-700 hover:bg-red-100 dark:border-red-800 dark:bg-red-950/60 dark:text-red-300 dark:hover:bg-red-900/60 cursor-pointer shrink-0"
          >
            <History size={14} />
            롤백 복원 실행
          </button>
        </div>

        {rollbackResult && (
          <div className="mt-3 text-xs text-emerald-600 dark:text-emerald-400 font-semibold">
            ✔ {rollbackResult.message}
          </div>
        )}
      </div>
    </div>
  )
}
