import React from 'react'
import { Sparkles, Wrench, Info, Loader2, FileText } from 'lucide-react'

export interface ChangelogViewerProps {
  content?: string | null
  isLoading?: boolean
  className?: string
}

function parseInlineMarkdown(text: string): React.ReactNode[] {
  // **볼드** 및 `인라인코드` 정규식 분리
  const parts = text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g)
  return parts.map((part, index) => {
    if (part.startsWith('**') && part.endsWith('**')) {
      return (
        <strong key={index} className="font-semibold text-slate-100">
          {part.slice(2, -2)}
        </strong>
      )
    }
    if (part.startsWith('`') && part.endsWith('`')) {
      return (
        <code
          key={index}
          className="rounded bg-slate-800/90 px-1.5 py-0.5 font-mono text-[11px] text-blue-300 border border-slate-700/60"
        >
          {part.slice(1, -1)}
        </code>
      )
    }
    return part
  })
}

function getCategoryBadge(title: string): {
  icon: React.ReactNode
  label: string
  colorClass: string
} {
  const lower = title.toLowerCase()
  if (
    lower.includes('신규') ||
    lower.includes('기능') ||
    lower.includes('개선') ||
    lower.includes('feat')
  ) {
    return {
      icon: <Sparkles size={13} className="text-emerald-400" />,
      label: title,
      colorClass: 'bg-emerald-500/10 text-emerald-400 border-emerald-500/25'
    }
  }
  if (
    lower.includes('버그') ||
    lower.includes('수정') ||
    lower.includes('fix') ||
    lower.includes('오류')
  ) {
    return {
      icon: <Wrench size={13} className="text-amber-400" />,
      label: title,
      colorClass: 'bg-amber-500/10 text-amber-400 border-amber-500/25'
    }
  }
  return {
    icon: <Info size={13} className="text-sky-400" />,
    label: title,
    colorClass: 'bg-sky-500/10 text-sky-400 border-sky-500/25'
  }
}

export default function ChangelogViewer({
  content,
  isLoading = false,
  className = ''
}: ChangelogViewerProps): React.JSX.Element {
  if (isLoading) {
    return (
      <div
        className={`flex flex-col items-center justify-center gap-3 py-8 text-slate-400 ${className}`}
      >
        <Loader2 size={24} className="animate-spin text-blue-400" />
        <span className="text-xs">업데이트 내역을 불러오는 중...</span>
      </div>
    )
  }

  const trimmed = content?.trim()
  if (!trimmed) {
    return (
      <div
        className={`flex flex-col items-center justify-center gap-2 py-8 text-center text-slate-400 ${className}`}
      >
        <FileText size={22} className="text-slate-500" />
        <p className="text-xs">상세 변경 내역을 불러오지 못했습니다.</p>
        <p className="text-[11px] text-slate-500">
          하단의 [전체 변경 이력]을 통해 전체 패치 내역을 확인하실 수 있습니다.
        </p>
      </div>
    )
  }

  const lines = trimmed.replace(/\r\n/g, '\n').split('\n')
  const elements: React.ReactNode[] = []
  let currentCategory: string | null = null

  lines.forEach((line, idx) => {
    const rawTrimmed = line.trim()
    if (!rawTrimmed) return

    // ### 카테고리 헤더
    const h3Match = line.match(/^###\s+(.*)$/)
    if (h3Match) {
      currentCategory = h3Match[1].trim()
      const badge = getCategoryBadge(currentCategory)
      elements.push(
        <div key={`h3-${idx}`} className="mt-3.5 first:mt-0 mb-2 flex items-center gap-1.5">
          <span
            className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-xs font-semibold ${badge.colorClass}`}
          >
            {badge.icon}
            {badge.label}
          </span>
        </div>
      )
      return
    }

    // ## 버전 헤더가 포함되어 있는 경우 (예: ## [2.44.0])
    const h2Match = line.match(/^##\s+(.*)$/)
    if (h2Match) {
      elements.push(
        <div
          key={`h2-${idx}`}
          className="mt-2 mb-1.5 font-bold text-slate-200 text-xs border-b border-slate-800 pb-1"
        >
          {h2Match[1].trim()}
        </div>
      )
      return
    }

    // 하위 리스트 (들여쓰기 2칸 이상: '  -' 또는 '    -')
    const subListMatch = line.match(/^(\s{2,}|\t+)-\s+(.*)$/)
    if (subListMatch) {
      elements.push(
        <div
          key={`sub-${idx}`}
          className="ml-5 my-1 flex items-start gap-1.5 text-[11.5px] text-slate-300/90 leading-relaxed"
        >
          <span className="text-slate-500 select-none mt-0.5 text-xs">•</span>
          <div className="flex-1">{parseInlineMarkdown(subListMatch[2].trim())}</div>
        </div>
      )
      return
    }

    // 최상위 리스트 ('- 내용')
    const listMatch = line.match(/^-\s+(.*)$/)
    if (listMatch) {
      elements.push(
        <div
          key={`li-${idx}`}
          className="mt-2 mb-1 flex items-start gap-2 text-xs text-slate-200 leading-relaxed"
        >
          <span className="text-blue-400 select-none mt-1 text-[9px]">▪</span>
          <div className="flex-1">{parseInlineMarkdown(listMatch[1].trim())}</div>
        </div>
      )
      return
    }

    // 구분선
    if (rawTrimmed === '---') {
      elements.push(<hr key={`hr-${idx}`} className="my-2.5 border-slate-800" />)
      return
    }

    // 일반 텍스트 문단
    elements.push(
      <p key={`p-${idx}`} className="my-1 text-xs text-slate-300 leading-relaxed">
        {parseInlineMarkdown(rawTrimmed)}
      </p>
    )
  })

  return <div className={`space-y-0.5 ${className}`}>{elements}</div>
}
