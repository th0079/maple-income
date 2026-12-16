import React, { type ReactNode, useEffect, useRef, useState } from 'react'
import {
  Camera,
  ChevronDown,
  ChevronUp,
  ClipboardPaste,
  ImagePlus,
  Loader2,
  RotateCcw,
  X,
  ZoomIn
} from 'lucide-react'
import { Button, IconButton, cx } from '../../design-system'
import { useOcrDropZone, useWindowImagePaste } from '../../hooks/useOcrInput'
import { useNoticeStore } from '../../stores/noticeStore'
import { getOcrExamples, getOcrNotices, type OcrExamplePreset } from '../../utils/ocr/examples'
import { readImageFromClipboard } from '../../utils/ocr/recognizeWithPreprocess'

export interface OcrBannerField {
  label: string
  value: string
  tone?: 'default' | 'emerald' | 'amber'
}

export interface OcrBannerChoice {
  id: string
  label: string
  active?: boolean
  onSelect: () => void
  /** 한 번에 등록할 줄로 체크했는지 (onToggleCheck가 있을 때만 체크 상자를 그린다) */
  checked?: boolean
  /** 체크할 수 없는 줄 (등록할 수 없는 아이템 등) */
  checkDisabled?: boolean
  onToggleCheck?: () => void
}

export interface OcrItemChoices {
  label: string
  options: ReadonlyArray<{
    id: string
    label: string
    active: boolean
    onSelect: () => void
  }>
}

/** 체크한 줄을 한 번에 등록하는 단추 */
export interface OcrBulkAction {
  label: string
  disabled: boolean
  onRun: () => void
  /** 단추 왼쪽에 둘 등록 대상 선택 (캐릭터·파티·수수료 등) */
  target?: ReactNode
  /** 여러 줄일 때 한 줄 단추를 숨기고 이 단추만 둔다 (한 줄 단추도 바로 저장하는 창이라 두 단추가 겹칠 때) */
  replacesApply?: boolean
}

export interface OcrOpenButtonProps {
  label?: string
  size?: 'xs' | 'sm'
  onClick: () => void
  className?: string
  title?: string
}

/** Button placed on entry cards that opens the OCR paste/example modal. */
export function OcrOpenButton({
  label = '스샷 입력',
  size = 'sm',
  onClick,
  className,
  title = '스크린샷으로 자동 채움'
}: OcrOpenButtonProps): React.JSX.Element {
  const isXs = size === 'xs'
  return (
    <button
      type="button"
      onClick={onClick}
      title={title}
      className={cx(
        'inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-lg border border-indigo-200 bg-indigo-50 font-semibold whitespace-nowrap text-indigo-700 transition hover:border-indigo-300 hover:bg-indigo-100 dark:border-indigo-500/30 dark:bg-indigo-500/10 dark:text-indigo-300 dark:hover:border-indigo-500/50 dark:hover:bg-indigo-500/20',
        isXs ? 'px-2 py-1 text-[11px]' : 'h-8 px-2.5 text-xs',
        className
      )}
    >
      <Camera size={isXs ? 11 : 13} className="shrink-0" />
      <span>{label}</span>
    </button>
  )
}

export interface OcrCaptureModalProps {
  open: boolean
  title: string
  examplePreset: OcrExamplePreset
  busy: boolean
  previewBlob: Blob | null
  statusTone?: 'info' | 'warning' | 'error'
  statusMessage?: string
  fields?: OcrBannerField[]
  /** 현재 선택한 줄의 아이템 후보(예: 특수 스킬 반지 Lv3·Lv4) 선택 */
  itemChoices?: OcrItemChoices
  choices?: OcrBannerChoice[]
  /** 여러 줄을 체크해 한 번에 등록 (줄이 2개 이상일 때 적용 옆에 단추) */
  bulkAction?: OcrBulkAction
  rawText?: string
  canApply: boolean
  /** 인식한 줄을 쓰는 단추 글자 (입력란만 채우는 창은 기본값, 바로 저장하는 창은 그 동작 이름) */
  applyLabel?: string
  onImageBlob: (blob: Blob) => void | Promise<void>
  onReset?: () => void
  onApply: () => void
  onClose: () => void
}

/** Modal dialog for pasting or dropping an in-game screenshot, inspecting example layouts, and applying parsed values. */
export function OcrCaptureModal({
  open,
  title,
  examplePreset,
  busy,
  previewBlob,
  statusTone = 'info',
  statusMessage,
  fields,
  itemChoices,
  choices,
  bulkAction,
  rawText,
  canApply,
  applyLabel = '입력란 채우기',
  onImageBlob,
  onReset,
  onApply,
  onClose
}: OcrCaptureModalProps): React.JSX.Element | null {
  const fileInputRef = useRef<HTMLInputElement | null>(null)
  const [thumbUrl, setThumbUrl] = useState<string | null>(null)
  const [showRaw, setShowRaw] = useState(false)
  const [examplesOverride, setExamplesOverride] = useState<boolean | null>(null)
  const [zoomedImage, setZoomedImage] = useState<{ src: string; label: string } | null>(null)
  const showBulk = Boolean(bulkAction && choices && choices.length > 1)
  const hideApply = showBulk && Boolean(bulkAction?.replacesApply)

  useWindowImagePaste(onImageBlob, open && !busy)
  const { isDragOver, dropZoneProps } = useOcrDropZone(onImageBlob, !open || busy)

  useEffect(() => {
    if (!open) {
      setShowRaw(false)
      setExamplesOverride(null)
      setZoomedImage(null)
    }
  }, [open])

  useEffect(() => {
    setThumbUrl(null)
    if (!previewBlob) return
    let cancelled = false
    const reader = new FileReader()
    reader.onload = () => {
      if (!cancelled && typeof reader.result === 'string') {
        setThumbUrl(reader.result)
      }
    }
    reader.onerror = () => {
      if (!cancelled) setThumbUrl(null)
    }
    // CSP(img-src)가 blob:을 허용하지 않으므로 data URL로 읽는다
    reader.readAsDataURL(previewBlob)
    return () => {
      cancelled = true
      reader.abort()
    }
  }, [previewBlob])

  useEffect(() => {
    if (!open) return
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') {
        if (zoomedImage) {
          event.stopPropagation()
          setZoomedImage(null)
          return
        }
        onClose()
      } else if (event.key === 'Enter' && !zoomedImage && canApply && !busy) {
        const tag = (event.target as HTMLElement | null)?.tagName
        if (tag !== 'BUTTON') {
          event.preventDefault()
          onApply()
        }
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [open, zoomedImage, canApply, busy, onApply, onClose])

  if (!open) return null

  const examples = getOcrExamples(examplePreset)
  const notices = getOcrNotices(examplePreset)
  const hasWideExample = examples.some((ex) => ex.wide)
  const allWideExamples = examples.length > 0 && examples.every((ex) => ex.wide)
  const hasResult = Boolean(previewBlob || statusMessage)
  const showExamples = examplesOverride ?? !hasResult

  async function handlePasteButton(): Promise<void> {
    if (busy) return
    const blob = await readImageFromClipboard()
    if (!blob) {
      useNoticeStore.getState().pushNotice('클립보드에 이미지가 없습니다', 'info')
      return
    }
    await onImageBlob(blob)
  }

  function handleFileChange(event: React.ChangeEvent<HTMLInputElement>): void {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (file) {
      void onImageBlob(file)
    }
  }

  const toneBoxClass =
    statusTone === 'error'
      ? 'border-red-200 bg-red-50/70 text-red-700 dark:border-red-800/50 dark:bg-red-950/30 dark:text-red-300'
      : statusTone === 'warning'
        ? 'border-amber-200 bg-amber-50/70 text-amber-800 dark:border-amber-800/50 dark:bg-amber-950/30 dark:text-amber-300'
        : 'border-indigo-200 bg-indigo-50/60 text-indigo-800 dark:border-indigo-500/30 dark:bg-indigo-950/30 dark:text-indigo-200'

  return (
    <div
      className="fixed inset-0 z-[110] flex items-center justify-center bg-black/50 p-4"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={cx(
          'flex max-h-[90vh] w-full flex-col overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-2xl dark:border-gray-700 dark:bg-gray-800',
          hasWideExample ? 'max-w-2xl' : 'max-w-lg'
        )}
      >
        <div className="flex items-center justify-between border-b border-gray-200 px-5 py-3.5 dark:border-gray-700">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-500/15 text-indigo-600 dark:text-indigo-400">
              <Camera size={18} />
            </span>
            <h2 className="text-base font-bold text-gray-900 dark:text-white">{title}</h2>
          </div>
          <IconButton icon={X} tone="muted" aria-label="닫기" title="닫기" onClick={onClose} />
        </div>

        <input
          ref={fileInputRef}
          type="file"
          accept="image/png,image/jpeg,image/webp"
          className="hidden"
          onChange={handleFileChange}
        />

        <div className="space-y-4 overflow-y-auto px-5 py-4">
          {/* 붙여넣기 · 드롭 영역 */}
          <div
            {...dropZoneProps}
            className={cx(
              'rounded-2xl border-2 border-dashed p-4 transition',
              isDragOver
                ? 'border-indigo-500 bg-indigo-50/80 dark:border-indigo-400 dark:bg-indigo-950/40'
                : 'border-gray-200 bg-gray-50/70 dark:border-gray-700 dark:bg-gray-900/40'
            )}
          >
            {busy ? (
              <div className="flex flex-col items-center justify-center gap-2 py-6 text-xs font-semibold text-indigo-600 dark:text-indigo-300">
                <Loader2 size={22} className="animate-spin" />
                <span>인식 중...</span>
              </div>
            ) : !hasResult ? (
              <div className="flex flex-col items-center justify-center gap-3 py-4 text-center">
                <div className="flex items-center gap-1.5 text-sm font-bold text-gray-800 dark:text-gray-100">
                  <kbd className="rounded-md border border-gray-300 bg-white px-2 py-0.5 font-sans text-xs font-semibold text-gray-700 shadow-2xs dark:border-gray-600 dark:bg-gray-800 dark:text-gray-200">
                    Ctrl+V
                  </kbd>
                  <span>스크린샷 붙여넣기</span>
                </div>
                <div className="flex flex-wrap items-center justify-center gap-2">
                  <button
                    type="button"
                    onClick={() => void handlePasteButton()}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-xs font-semibold text-indigo-700 transition hover:bg-indigo-100 dark:border-indigo-500/30 dark:bg-indigo-500/15 dark:text-indigo-300 dark:hover:bg-indigo-500/25"
                  >
                    <ClipboardPaste size={13} />
                    클립보드 붙여넣기
                  </button>
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-gray-300 bg-white px-3 py-1.5 text-xs font-semibold text-gray-700 transition hover:bg-gray-50 dark:border-gray-600 dark:bg-gray-800 dark:text-gray-200 dark:hover:bg-gray-700"
                  >
                    <ImagePlus size={13} />
                    파일 선택
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                {thumbUrl && (
                  <button
                    type="button"
                    onClick={() => setZoomedImage({ src: thumbUrl, label: '붙여넣은 스크린샷' })}
                    title="크게 보기"
                    className="group relative flex w-full cursor-zoom-in justify-center rounded-xl border border-black/10 bg-gray-900/90 p-2 dark:border-white/10"
                  >
                    <img
                      src={thumbUrl}
                      alt="붙여넣은 스크린샷"
                      className="max-h-40 w-auto max-w-full rounded object-contain"
                    />
                    <span className="absolute right-2 bottom-2 inline-flex items-center gap-1 rounded-md bg-black/65 px-1.5 py-0.5 text-[10px] font-medium text-white opacity-0 transition group-hover:opacity-100">
                      <ZoomIn size={11} />
                      확대
                    </span>
                  </button>
                )}

                <div className={cx('rounded-xl border px-3 py-2.5 text-xs', toneBoxClass)}>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-bold">{statusMessage}</span>
                    <div className="ml-auto flex items-center gap-1">
                      {onReset && (
                        <button
                          type="button"
                          onClick={onReset}
                          className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-current/20 bg-white/60 px-1.5 py-0.5 text-[11px] font-semibold transition hover:bg-white dark:bg-gray-800/60 dark:hover:bg-gray-800"
                        >
                          <RotateCcw size={10} />
                          초기화
                        </button>
                      )}
                      {rawText && rawText.trim().length > 0 && (
                        <button
                          type="button"
                          onClick={() => setShowRaw((prev) => !prev)}
                          className="inline-flex cursor-pointer items-center gap-0.5 rounded px-1.5 py-0.5 text-[11px] font-medium opacity-80 hover:bg-black/5 hover:opacity-100 dark:hover:bg-white/10"
                        >
                          원문
                          {showRaw ? <ChevronUp size={11} /> : <ChevronDown size={11} />}
                        </button>
                      )}
                    </div>
                  </div>

                  {fields && fields.length > 0 && (
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {fields.map((field, index) => (
                        <span
                          key={`${field.label}-${index}`}
                          className={cx(
                            'inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-semibold tabular-nums',
                            field.tone === 'emerald'
                              ? 'border-emerald-300 bg-emerald-50 text-emerald-700 dark:border-emerald-700/60 dark:bg-emerald-950/50 dark:text-emerald-300'
                              : field.tone === 'amber'
                                ? 'border-amber-300 bg-amber-50 text-amber-700 dark:border-amber-700/60 dark:bg-amber-950/50 dark:text-amber-300'
                                : 'border-current/15 bg-white/80 text-gray-800 dark:bg-gray-900/60 dark:text-gray-100'
                          )}
                        >
                          {field.label && (
                            <span className="font-normal text-gray-500 dark:text-gray-400">
                              {field.label}
                            </span>
                          )}
                          <span>{field.value}</span>
                        </span>
                      ))}
                    </div>
                  )}

                  {itemChoices && itemChoices.options.length > 1 && (
                    <div className="mt-2 flex flex-wrap items-center gap-1.5">
                      <span className="text-[11px] font-medium text-gray-500 dark:text-gray-400">
                        {itemChoices.label}
                      </span>
                      {itemChoices.options.map((option) => (
                        <button
                          key={option.id}
                          type="button"
                          onClick={option.onSelect}
                          aria-pressed={option.active}
                          data-ocr-level-option={option.label}
                          className={cx(
                            'cursor-pointer rounded-md border px-2 py-0.5 text-[11px] font-semibold transition',
                            option.active
                              ? 'border-indigo-500 bg-indigo-600 text-white dark:border-indigo-400 dark:bg-indigo-500'
                              : 'border-current/25 bg-white/70 hover:bg-white dark:bg-gray-800/70 dark:hover:bg-gray-800'
                          )}
                        >
                          {option.label}
                        </button>
                      ))}
                    </div>
                  )}

                  {choices && choices.length > 1 && (
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {choices.map((choice) => (
                        <span key={choice.id} className="inline-flex items-center gap-1">
                          {choice.onToggleCheck && (
                            <input
                              type="checkbox"
                              checked={Boolean(choice.checked)}
                              disabled={choice.checkDisabled}
                              onChange={choice.onToggleCheck}
                              aria-label={`${choice.label} 한 번에 등록`}
                              data-ocr-bulk-check={choice.id}
                              className="h-3.5 w-3.5 cursor-pointer accent-indigo-600 disabled:cursor-not-allowed"
                            />
                          )}
                          <button
                            type="button"
                            onClick={choice.onSelect}
                            className={cx(
                              'cursor-pointer rounded-md border px-2 py-0.5 text-[11px] font-medium transition',
                              choice.active
                                ? 'border-indigo-500 bg-indigo-600 text-white dark:border-indigo-400 dark:bg-indigo-500'
                                : 'border-current/25 bg-white/70 hover:bg-white dark:bg-gray-800/70 dark:hover:bg-gray-800'
                            )}
                          >
                            {choice.label}
                          </button>
                        </span>
                      ))}
                    </div>
                  )}

                  {showRaw && rawText && (
                    <pre className="mt-2 max-h-24 overflow-auto whitespace-pre-wrap rounded-lg bg-white/75 p-2 font-mono text-[11px] text-gray-700 dark:bg-gray-900/60 dark:text-gray-300">
                      {rawText}
                    </pre>
                  )}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-gray-500 dark:text-gray-400">
                  <span>다른 스샷으로 바꾸거나 이어서 인식: Ctrl+V</span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => void handlePasteButton()}
                      className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-gray-300 bg-white px-2 py-1 text-[11px] font-semibold text-gray-700 hover:bg-gray-50 dark:border-gray-600 dark:bg-gray-800 dark:text-gray-200 dark:hover:bg-gray-700"
                    >
                      <ClipboardPaste size={11} />
                      붙여넣기
                    </button>
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-gray-300 bg-white px-2 py-1 text-[11px] font-semibold text-gray-700 hover:bg-gray-50 dark:border-gray-600 dark:bg-gray-800 dark:text-gray-200 dark:hover:bg-gray-700"
                    >
                      <ImagePlus size={11} />
                      파일
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* 예시 이미지 */}
          <div className="rounded-xl border border-gray-200 bg-gray-50/50 p-3 dark:border-gray-700 dark:bg-gray-900/30">
            <button
              type="button"
              onClick={() => setExamplesOverride((prev) => !(prev ?? !hasResult))}
              className="flex w-full cursor-pointer items-center justify-between text-xs font-semibold text-gray-700 dark:text-gray-200"
            >
              <span>인식 예시 ({examples.length})</span>
              {showExamples ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
            </button>
            {showExamples && (
              <div
                className={cx(
                  'mt-2.5 grid gap-2',
                  examples.length === 1 || allWideExamples
                    ? 'grid-cols-1'
                    : 'grid-cols-1 sm:grid-cols-2'
                )}
              >
                {examples.map((ex) => (
                  <button
                    key={ex.label}
                    type="button"
                    onClick={() => setZoomedImage({ src: ex.src, label: ex.label })}
                    title="크게 보기"
                    className="group flex cursor-zoom-in flex-col gap-1.5 rounded-lg border border-gray-200/80 bg-white p-2 text-left transition hover:border-indigo-300 dark:border-gray-700 dark:bg-gray-800/80 dark:hover:border-indigo-500/50"
                  >
                    <div className="flex w-full items-center justify-between gap-2">
                      <span className="text-[11px] font-semibold text-gray-600 dark:text-gray-300">
                        {ex.label}
                      </span>
                      <ZoomIn
                        size={12}
                        className="shrink-0 text-gray-400 transition group-hover:text-indigo-500 dark:text-gray-500 dark:group-hover:text-indigo-400"
                      />
                    </div>
                    <div
                      className={cx(
                        'flex w-full items-center justify-center overflow-hidden rounded-md bg-gray-900/90',
                        ex.wide ? 'p-1.5' : 'h-24 p-1'
                      )}
                    >
                      <img
                        src={ex.src}
                        alt={ex.label}
                        className={
                          ex.wide
                            ? 'h-auto w-full object-contain'
                            : 'max-h-full max-w-full object-contain'
                        }
                      />
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* 유의사항 */}
          <div className="rounded-xl border border-gray-200 bg-gray-50/50 px-3 py-2.5 dark:border-gray-700 dark:bg-gray-900/30">
            <p className="text-xs font-semibold text-gray-600 dark:text-gray-300">유의사항</p>
            <ul className="mt-1 list-disc space-y-0.5 pl-4 text-[11px] text-gray-500 dark:text-gray-400">
              {notices.map((notice) => (
                <li key={notice}>{notice}</li>
              ))}
            </ul>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-gray-200 px-5 py-3 dark:border-gray-700">
          {showBulk && bulkAction?.target && (
            <div className="mr-auto flex min-w-0 flex-wrap items-center gap-2">
              {bulkAction.target}
            </div>
          )}
          <Button type="button" variant="ghost" tone="neutral" size="lg" onClick={onClose}>
            취소
          </Button>
          {showBulk && bulkAction && (
            <Button
              type="button"
              size="lg"
              variant="solid"
              weight="bold"
              disabled={bulkAction.disabled || busy}
              onClick={bulkAction.onRun}
              data-ocr-bulk-register
            >
              {bulkAction.label}
            </Button>
          )}
          {!hideApply && (
            <Button
              type="button"
              size="lg"
              variant={showBulk ? 'outline' : 'solid'}
              weight="bold"
              disabled={!canApply || busy}
              onClick={onApply}
            >
              {applyLabel}
            </Button>
          )}
        </div>
      </div>

      {zoomedImage && (
        <div
          className="fixed inset-0 z-[120] flex items-center justify-center bg-black/80 p-6"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setZoomedImage(null)
          }}
        >
          <div className="max-h-[90vh] max-w-[92vw] overflow-auto rounded-2xl border border-white/15 bg-gray-900 p-4 shadow-2xl">
            <div className="mb-3 flex items-center justify-between gap-4">
              <span className="text-sm font-bold text-white">{zoomedImage.label}</span>
              <IconButton
                icon={X}
                tone="muted"
                aria-label="확대 닫기"
                title="닫기"
                onClick={() => setZoomedImage(null)}
              />
            </div>
            <img
              src={zoomedImage.src}
              alt={zoomedImage.label}
              className="h-auto max-w-full rounded object-contain"
            />
          </div>
        </div>
      )}
    </div>
  )
}
