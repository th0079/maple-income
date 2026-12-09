import React, { useEffect, useState, useRef, useMemo } from 'react'
import { ArrowUp, BadgeCheck, FileText, Loader2, Search, Sparkles, Tag, X } from 'lucide-react'
import { compareVersions } from '@shared/version'
import { Button, IconButton } from '../../design-system'
import ChangelogViewer from './ChangelogViewer'

declare const __APP_VERSION__: string

export interface ChangelogModalProps {
  isOpen: boolean
  onClose: () => void
}

interface ParsedVersion {
  id: string
  version: string
  date: string | null
  content: string
}

/**
 * CHANGELOG 전체 마크다운을 버전 단위 블록으로 파싱
 */
function parseChangelog(markdown: string): ParsedVersion[] {
  if (!markdown) return []

  const versionRegex = /^##\s+\[([^\]]+)\](?:\s*-\s*([^\n]+))?/gm
  const matches: { index: number; version: string; date: string | null }[] = []

  let match: RegExpExecArray | null
  while ((match = versionRegex.exec(markdown)) !== null) {
    const rawVersion = match[1]?.trim() ?? ''
    // Unreleased는 제외하거나 포함
    if (rawVersion.toLowerCase() === 'unreleased') continue

    matches.push({
      index: match.index,
      version: rawVersion,
      date: match[2]?.trim() ?? null
    })
  }

  const results: ParsedVersion[] = []
  for (let i = 0; i < matches.length; i++) {
    const current = matches[i]
    const nextIndex = i + 1 < matches.length ? matches[i + 1].index : markdown.length
    const rawBlock = markdown.slice(current.index, nextIndex)

    // '## [버전] ...' 헤더 라인을 제외한 본문만 추출
    const firstNewline = rawBlock.indexOf('\n')
    const content = firstNewline !== -1 ? rawBlock.slice(firstNewline + 1).trim() : ''

    const cleanVer = current.version.replace(/^v/, '')
    const id = `v-${cleanVer.replace(/[^a-zA-Z0-9_-]/g, '-')}`

    results.push({
      id,
      version: cleanVer,
      date: current.date,
      content
    })
  }

  // 설치 후 나온 릴리스가 덧붙어도 최신 버전이 맨 위에 오도록 버전 내림차순 정렬
  return results.sort((a, b) => compareVersions(b.version, a.version))
}

/**
 * 전체 패치내역(Changelog) 팝업 모달
 * - 앱 내부에서 전체 버전 변경 이력을 탐색
 * - 버전 목차(TOC)와 스크롤 동기화 및 부드러운 스크롤 이동 지원
 * - 검색을 통한 특정 패치 내역 빠른 탐색 지원
 */
export default function ChangelogModal({
  isOpen,
  onClose
}: ChangelogModalProps): React.JSX.Element | null {
  const [rawMarkdown, setRawMarkdown] = useState<string>('')
  const [isLoading, setIsLoading] = useState<boolean>(true)
  const [searchQuery, setSearchQuery] = useState<string>('')
  const [activeVersionId, setActiveVersionId] = useState<string>('')

  const scrollContainerRef = useRef<HTMLDivElement>(null)
  const versionRefs = useRef<Map<string, HTMLDivElement>>(new Map())
  const tocRef = useRef<HTMLDivElement>(null)

  // 마크다운 로드
  useEffect(() => {
    if (!isOpen) return

    let isMounted = true
    setIsLoading(true)

    window.updaterApi
      ?.getFullChangelog()
      .then((content) => {
        if (isMounted) {
          setRawMarkdown(content)
        }
      })
      .catch((err) => {
        console.error('[ChangelogModal] Failed to load full changelog:', err)
        if (isMounted) {
          setRawMarkdown('# 패치내역\n\n패치내역을 불러오지 못했습니다.')
        }
      })
      .finally(() => {
        if (isMounted) {
          setIsLoading(false)
        }
      })

    return () => {
      isMounted = false
    }
  }, [isOpen])

  // Esc 닫기
  useEffect(() => {
    if (!isOpen) return
    const handleKeyDown = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') {
        onClose()
      }
    }
    document.addEventListener('keydown', handleKeyDown)
    return () => document.removeEventListener('keydown', handleKeyDown)
  }, [isOpen, onClose])

  const parsedVersions = useMemo(() => {
    return parseChangelog(rawMarkdown)
  }, [rawMarkdown])

  // 첫 번째 버전을 기본 active로 설정
  useEffect(() => {
    if (parsedVersions.length > 0 && !activeVersionId) {
      setActiveVersionId(parsedVersions[0].id)
    }
  }, [parsedVersions, activeVersionId])

  // 검색 필터링
  const filteredVersions = useMemo(() => {
    if (!searchQuery.trim()) return parsedVersions
    const query = searchQuery.trim().toLowerCase()
    return parsedVersions.filter(
      (v) =>
        v.version.toLowerCase().includes(query) ||
        (v.date && v.date.toLowerCase().includes(query)) ||
        v.content.toLowerCase().includes(query)
    )
  }, [parsedVersions, searchQuery])

  // 스크롤 스파이 (ScrollSpy)
  const handleScroll = (): void => {
    const container = scrollContainerRef.current
    if (!container) return

    const containerTop = container.scrollTop + 60
    let currentId = activeVersionId

    for (const v of filteredVersions) {
      const el = versionRefs.current.get(v.id)
      if (el) {
        const top = el.offsetTop - container.offsetTop
        if (top <= containerTop) {
          currentId = v.id
        }
      }
    }

    if (currentId && currentId !== activeVersionId) {
      setActiveVersionId(currentId)
    }
  }

  // 본문을 스크롤해 보고 있는 버전이 바뀌면 목차도 그 버전이 가운데 오게 따라 스크롤한다
  // (scrollIntoView는 바깥 창까지 움직일 수 있어 목차 상자만 직접 옮긴다)
  useEffect(() => {
    const toc = tocRef.current
    if (!toc || !activeVersionId) return
    const item = toc.querySelector<HTMLElement>(
      `[data-toc-version="${CSS.escape(activeVersionId)}"]`
    )
    if (!item) return
    const target = item.offsetTop - (toc.clientHeight - item.offsetHeight) / 2
    toc.scrollTo({ top: Math.max(0, target), behavior: 'smooth' })
  }, [activeVersionId])

  // 특정 버전으로 스크롤 이동
  const scrollToVersion = (id: string): void => {
    setActiveVersionId(id)
    const el = versionRefs.current.get(id)
    const container = scrollContainerRef.current
    if (el && container) {
      const targetTop = el.offsetTop - container.offsetTop - 16
      container.scrollTo({ top: Math.max(0, targetTop), behavior: 'smooth' })
    }
  }

  if (!isOpen) return null

  const appVersion = typeof __APP_VERSION__ !== 'undefined' ? __APP_VERSION__ : ''
  // 정렬된 목록의 첫 버전이 가장 최근 릴리스 (설치 후 나온 릴리스 포함)
  const latestVersion = parsedVersions[0]?.version ?? ''
  const isNewerThanInstalled = (version: string): boolean =>
    Boolean(appVersion) && compareVersions(version, appVersion) > 0
  const newerCount = parsedVersions.filter((v) => isNewerThanInstalled(v.version)).length

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm animate-in fade-in duration-200"
      onClick={onClose}
    >
      <div
        className="dark w-full max-w-4xl max-h-[90vh] flex flex-col overflow-hidden rounded-2xl border border-slate-700/80 bg-slate-900/95 shadow-2xl text-slate-200"
        onClick={(event) => event.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-labelledby="changelog-modal-title"
      >
        {/* 헤더 */}
        <div className="flex items-center justify-between gap-3 border-b border-slate-800/90 px-6 py-4 shrink-0 bg-slate-950/40">
          <div className="flex items-center gap-3">
            <div className="rounded-xl bg-blue-500/15 p-2.5 text-blue-400 ring-1 ring-blue-500/30">
              <FileText size={20} />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 id="changelog-modal-title" className="text-sm font-bold text-slate-100">
                  전체 패치내역
                </h3>
                {appVersion && (
                  <span className="rounded-full bg-blue-500/20 border border-blue-500/30 px-2 py-0.5 text-[11px] font-semibold text-blue-300">
                    내 버전 v{appVersion}
                  </span>
                )}
                {latestVersion && latestVersion !== appVersion && (
                  <span className="rounded-full bg-emerald-500/20 border border-emerald-500/30 px-2 py-0.5 text-[11px] font-semibold text-emerald-300">
                    최신 v{latestVersion}
                  </span>
                )}
                <span className="text-[11px] text-slate-400">
                  총 {parsedVersions.length}개 릴리스
                </span>
              </div>
              <p className="mt-0.5 text-[11.5px] text-slate-400">
                {/* 새 릴리스를 못 받아 온 경우(오프라인 등)도 있어 '최신 버전 사용 중'이라고 단정하지 않는다 */}
                {!isLoading && newerCount > 0 ? (
                  <>
                    내 버전(v{appVersion}) 이후{' '}
                    <span className="font-semibold text-amber-300">{newerCount}개의 새 패치</span>가
                    있습니다. <span className="text-amber-300">새 패치</span> 표시가 붙은 버전에서
                    변경 사항을 확인하세요.
                  </>
                ) : (
                  'Maple Income의 신규 기능 추가, 편의성 개선 및 버그 수정 내역입니다.'
                )}
              </p>
            </div>
          </div>

          <IconButton
            icon={X}
            tone="dark"
            size="xs"
            iconSize={16}
            aria-label="닫기"
            onClick={onClose}
          />
        </div>

        {/* 검색 툴바 */}
        <div className="border-b border-slate-800/80 bg-slate-950/20 px-6 py-2.5 shrink-0 flex items-center justify-between gap-3">
          <div className="relative flex-1 max-w-sm">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              placeholder="버전 또는 변경 내용 검색..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full rounded-lg border border-slate-700/80 bg-slate-900/90 py-1.5 pl-8 pr-3 text-xs text-slate-100 placeholder-slate-500 focus:border-blue-500 focus:outline-none"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-200 cursor-pointer"
              >
                <X size={12} />
              </button>
            )}
          </div>

          <span className="text-[11px] text-slate-400">
            {filteredVersions.length}개 버전 표시 중
          </span>
        </div>

        {/* 본문 (2열 레이아웃: 메인 컨텐츠 + TOC 사이드바) */}
        <div className="flex-1 flex min-h-0 overflow-hidden">
          {/* 좌측 메인 릴리스 목록 */}
          <div
            ref={scrollContainerRef}
            onScroll={handleScroll}
            className="flex-1 overflow-y-auto p-6 space-y-6"
          >
            {isLoading ? (
              <div className="flex flex-col items-center justify-center py-20 text-slate-400 gap-3">
                <Loader2 size={24} className="animate-spin text-blue-400" />
                <span className="text-xs">패치내역을 불러오는 중...</span>
              </div>
            ) : filteredVersions.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-20 text-slate-500 gap-2">
                <Search size={24} className="opacity-50" />
                <span className="text-xs">일치하는 패치내역이 없습니다.</span>
              </div>
            ) : (
              filteredVersions.map((v, index) => {
                const isLatest = v.version === latestVersion
                const isInstalled = v.version === appVersion
                const isNewer = isNewerThanInstalled(v.version)
                // 새 패치 목록이 끝나고 내 버전 이하가 시작되는 지점에 구분선을 둔다
                const showInstalledDivider =
                  !isNewer && index > 0 && isNewerThanInstalled(filteredVersions[index - 1].version)
                return (
                  <React.Fragment key={v.id}>
                    {showInstalledDivider && (
                      <div className="flex items-center gap-3 text-[11px] text-slate-500">
                        <span className="h-px flex-1 bg-slate-700/70" />
                        여기부터 이미 설치된 버전의 내역
                        <span className="h-px flex-1 bg-slate-700/70" />
                      </div>
                    )}
                    <div
                      id={v.id}
                      ref={(el) => {
                        if (el) versionRefs.current.set(v.id, el)
                        else versionRefs.current.delete(v.id)
                      }}
                      className={`rounded-xl border p-5 transition-all duration-200 ${
                        activeVersionId === v.id
                          ? 'border-blue-500/50 bg-slate-950/70 shadow-lg ring-1 ring-blue-500/20'
                          : isNewer
                            ? 'border-amber-500/30 bg-slate-950/50 hover:border-amber-500/50'
                            : 'border-slate-800 bg-slate-950/50 hover:border-slate-700/80'
                      }`}
                    >
                      {/* 버전 카드 헤더 */}
                      <div className="flex items-center justify-between pb-3 mb-3 border-b border-slate-800/80">
                        <div className="flex items-center gap-2.5">
                          <span className="text-base font-bold text-slate-100 tracking-tight">
                            v{v.version}
                          </span>
                          {isLatest && (
                            <span className="flex items-center gap-1 rounded-full bg-emerald-500/20 border border-emerald-500/30 px-2 py-0.5 text-[10.5px] font-semibold text-emerald-300">
                              <Sparkles size={11} />
                              최신 버전
                            </span>
                          )}
                          {isInstalled && (
                            <span className="flex items-center gap-1 rounded-full bg-blue-500/20 border border-blue-500/30 px-2 py-0.5 text-[10.5px] font-semibold text-blue-300">
                              <BadgeCheck size={11} />내 버전
                            </span>
                          )}
                          {isNewer && (
                            <span className="flex items-center gap-1 rounded-full bg-amber-500/15 border border-amber-500/30 px-2 py-0.5 text-[10.5px] font-semibold text-amber-300">
                              <ArrowUp size={11} />새 패치
                            </span>
                          )}
                        </div>
                        {v.date && (
                          <span className="text-[11px] text-slate-400 font-mono">{v.date}</span>
                        )}
                      </div>

                      {/* 버전 변경내역 본문 */}
                      <ChangelogViewer content={v.content} isLoading={false} />
                    </div>
                  </React.Fragment>
                )
              })
            )}
          </div>

          {/* 우측 버전 목차 (TOC) 사이드바 */}
          <aside className="w-56 shrink-0 border-l border-slate-800/80 bg-slate-950/40 p-4 hidden md:flex flex-col">
            <div className="flex items-center gap-1.5 pb-2.5 mb-2.5 border-b border-slate-800/80 text-xs font-semibold text-slate-300">
              <Tag size={13} className="text-blue-400" />
              <span>버전 목차</span>
              <span className="ml-auto rounded bg-slate-800 px-1.5 py-0.5 text-[10px] text-slate-400 font-mono">
                {filteredVersions.length}
              </span>
            </div>

            <div ref={tocRef} className="relative flex-1 overflow-y-auto space-y-1 pr-1">
              {filteredVersions.map((v) => {
                const isActive = activeVersionId === v.id
                return (
                  <button
                    key={v.id}
                    type="button"
                    data-toc-version={v.id}
                    onClick={() => scrollToVersion(v.id)}
                    className={`w-full text-left px-2.5 py-1.5 rounded-lg text-xs transition-colors flex items-center justify-between cursor-pointer ${
                      isActive
                        ? 'bg-blue-600/20 text-blue-300 font-bold border border-blue-500/30 shadow-sm'
                        : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/50'
                    }`}
                  >
                    <span className="font-mono truncate">v{v.version}</span>
                    {v.version === latestVersion ? (
                      <span className="text-[9.5px] text-emerald-400 font-medium">최신</span>
                    ) : v.version === appVersion ? (
                      <span className="text-[9.5px] text-blue-300 font-medium">내 버전</span>
                    ) : isNewerThanInstalled(v.version) ? (
                      <span className="text-[9.5px] text-amber-300 font-medium">새 패치</span>
                    ) : (
                      v.date && (
                        <span className="text-[10px] text-slate-500 font-normal">
                          {v.date.slice(5)}
                        </span>
                      )
                    )}
                  </button>
                )
              })}
            </div>
          </aside>
        </div>

        {/* 푸터 */}
        <div className="flex items-center justify-between gap-3 border-t border-slate-800/90 bg-slate-950/60 px-6 py-3.5 shrink-0">
          <span className="text-xs text-slate-500">
            버전 목차를 클릭하면 해당 패치 위치로 바로 이동합니다.
          </span>
          <Button variant="outline" tone="dark" onClick={onClose}>
            닫기
          </Button>
        </div>
      </div>
    </div>
  )
}
