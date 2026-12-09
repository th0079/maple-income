import React, { useMemo } from 'react'
import { Check } from 'lucide-react'
import {
  parseInlineMarkdown,
  parseMarkdownBlocks,
  type MarkdownInlineToken
} from '../../utils/simpleMarkdown'

function InlineTokens({ tokens }: { tokens: MarkdownInlineToken[] }): React.JSX.Element {
  return (
    <>
      {tokens.map((token, idx) => {
        switch (token.type) {
          case 'text':
            return <React.Fragment key={idx}>{token.text}</React.Fragment>
          case 'bold':
            return (
              <strong key={idx} className="font-bold text-gray-900 dark:text-white">
                <InlineTokens tokens={token.children} />
              </strong>
            )
          case 'italic':
            return (
              <em key={idx} className="italic">
                <InlineTokens tokens={token.children} />
              </em>
            )
          case 'strike':
            return (
              <del key={idx} className="text-gray-400 line-through dark:text-gray-500">
                <InlineTokens tokens={token.children} />
              </del>
            )
          case 'code':
            return (
              <code
                key={idx}
                className="rounded bg-gray-100 px-1.5 py-0.5 font-mono text-[12px] text-rose-600 dark:bg-gray-700/80 dark:text-rose-300"
              >
                {token.text}
              </code>
            )
          case 'link':
            return (
              <a
                key={idx}
                href={token.url}
                target="_blank"
                rel="noreferrer"
                className="text-blue-600 underline underline-offset-2 hover:text-blue-700 dark:text-blue-400 dark:hover:text-blue-300"
              >
                {token.label}
              </a>
            )
        }
      })}
    </>
  )
}

function renderInline(text: string): React.JSX.Element {
  return <InlineTokens tokens={parseInlineMarkdown(text)} />
}

export default function MarkdownView({
  content,
  onToggleCheckbox,
  emptyText = '내용이 없습니다.'
}: {
  content: string
  onToggleCheckbox?: (lineIndex: number) => void
  emptyText?: string
}): React.JSX.Element {
  const blocks = useMemo(() => parseMarkdownBlocks(content), [content])

  if (blocks.length === 0) {
    return <p className="text-sm text-gray-400 dark:text-gray-500">{emptyText}</p>
  }

  return (
    <div className="min-w-0 space-y-2.5 break-words text-sm leading-relaxed text-gray-700 dark:text-gray-200">
      {blocks.map((block, index) => {
        switch (block.type) {
          case 'heading': {
            if (block.level === 1) {
              return (
                <h1
                  key={index}
                  className="border-b border-gray-200 pb-1.5 text-lg font-bold text-gray-900 dark:border-gray-700 dark:text-white"
                >
                  {renderInline(block.text)}
                </h1>
              )
            }
            if (block.level === 2) {
              return (
                <h2 key={index} className="pt-1 text-base font-bold text-gray-900 dark:text-white">
                  {renderInline(block.text)}
                </h2>
              )
            }
            return (
              <h3 key={index} className="pt-0.5 text-sm font-bold text-gray-900 dark:text-white">
                {renderInline(block.text)}
              </h3>
            )
          }
          case 'paragraph':
            return (
              <p key={index} className="whitespace-pre-wrap break-words">
                {block.lines.map((line, lineIdx) => (
                  <React.Fragment key={lineIdx}>
                    {lineIdx > 0 && <br />}
                    {renderInline(line)}
                  </React.Fragment>
                ))}
              </p>
            )
          case 'code':
            return (
              <pre
                key={index}
                className="overflow-x-auto rounded-xl border border-gray-200 bg-gray-900 px-3.5 py-2.5 font-mono text-xs text-gray-100 dark:border-gray-700 dark:bg-gray-950"
              >
                <code>{block.code}</code>
              </pre>
            )
          case 'blockquote':
            return (
              <blockquote
                key={index}
                className="border-l-2 border-amber-400 bg-amber-50/60 py-1 pr-3 pl-3 text-gray-600 dark:border-amber-500/70 dark:bg-amber-950/20 dark:text-gray-300"
              >
                {block.lines.map((line, lineIdx) => (
                  <React.Fragment key={lineIdx}>
                    {lineIdx > 0 && <br />}
                    {renderInline(line)}
                  </React.Fragment>
                ))}
              </blockquote>
            )
          case 'hr':
            return <hr key={index} className="border-gray-200 dark:border-gray-700" />
          case 'ul':
            return (
              <ul key={index} className="list-disc space-y-1 pl-5">
                {block.items.map((item, itemIdx) => (
                  <li key={itemIdx}>{renderInline(item)}</li>
                ))}
              </ul>
            )
          case 'ol':
            return (
              <ol key={index} className="list-decimal space-y-1 pl-5">
                {block.items.map((item, itemIdx) => (
                  <li key={itemIdx} value={item.number}>
                    {renderInline(item.text)}
                  </li>
                ))}
              </ol>
            )
          case 'checklist':
            return (
              <ul key={index} className="space-y-1.5">
                {block.items.map((item) => (
                  <li key={item.lineIndex} className="flex items-start gap-2">
                    <button
                      type="button"
                      onClick={() => onToggleCheckbox?.(item.lineIndex)}
                      disabled={!onToggleCheckbox}
                      aria-label={item.checked ? '체크 해제' : '체크'}
                      className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded border transition ${
                        item.checked
                          ? 'border-blue-600 bg-blue-600 text-white'
                          : 'border-gray-300 bg-white hover:border-blue-400 dark:border-gray-600 dark:bg-gray-900'
                      } ${onToggleCheckbox ? 'cursor-pointer' : 'cursor-default'}`}
                    >
                      {item.checked && <Check size={11} strokeWidth={3} />}
                    </button>
                    <span
                      className={
                        item.checked ? 'text-gray-400 line-through dark:text-gray-500' : undefined
                      }
                    >
                      {renderInline(item.text)}
                    </span>
                  </li>
                ))}
              </ul>
            )
        }
      })}
    </div>
  )
}
