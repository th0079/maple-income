import React, { useState } from 'react'
import { OcrCaptureModal, type OcrBannerField } from '../Common/OcrCaptureTrigger'
import { formatMeso } from '../../utils/incomeCalculator'
import {
  describeAuctionEnhancement,
  parseAuctionOcr,
  pickAuctionUnitPrice,
  type ParsedAuctionRow
} from '../../utils/ocr/parseAuction'
import { runOcrOnBlob } from '../../utils/ocr/recognizeWithPreprocess'
import { useLatestRequest } from '../../hooks/useLatestRequest'
import { userErrorMessage } from '../../utils/ipcErrorMessage'

interface CustomItemOcrDraft {
  previewBlob: Blob | null
  rows: ParsedAuctionRow[]
  selectedIndex: number
  rawText?: string
  error?: string
}

/** 직접 등록에 채울 아이템 이름 (강화 표기를 뗀 이름) */
function rowItemName(row: ParsedAuctionRow): string {
  return (row.baseItemName ?? row.itemName).trim()
}

function canFillRow(row: ParsedAuctionRow): boolean {
  return rowItemName(row) !== '' && pickAuctionUnitPrice(row) !== undefined
}

/**
 * 아이템 직접 등록의 [스샷 입력]: 경매장 스샷에서 이름·개당 시세를 읽어 입력란을 채운다.
 * 목록에 없는 아이템을 넣는 칸이라 드롭 사전으로 이름을 바꾸지 않고(내가 등록한 이름만 맞춤) 등록할 수 있는지도 따지지 않는다
 */
export default function CustomItemOcrModal({
  open,
  registeredNames,
  onFill,
  onClose
}: {
  open: boolean
  /** 이미 등록한 아이템 이름 (같은 아이템이면 그 이름으로 맞춘다) */
  registeredNames: readonly string[]
  onFill: (name: string, unitPrice: number) => void
  onClose: () => void
}): React.JSX.Element {
  const [busy, setBusy] = useState(false)
  const [draft, setDraft] = useState<CustomItemOcrDraft | null>(null)
  const request = useLatestRequest()

  // 창을 닫거나 초기화하면 진행 중인 인식 결과는 버린다
  function reset(): void {
    request.cancel()
    setBusy(false)
    setDraft(null)
  }

  async function handleBlob(blob: Blob): Promise<void> {
    if (busy) return
    const requestId = request.begin()
    setBusy(true)
    try {
      const ocrRes = await runOcrOnBlob(blob, { preset: 'auction' })
      if (!request.isLatest(requestId)) return
      if (!ocrRes.ok) {
        setDraft({ previewBlob: blob, rows: [], selectedIndex: 0, error: ocrRes.message })
        return
      }
      let rows = parseAuctionOcr(ocrRes.lines, registeredNames)
      let rawText = ocrRes.text
      if (!rows.some(canFillRow)) {
        const fallbackRes = await runOcrOnBlob(blob, { preset: 'standard' })
        if (fallbackRes.ok) {
          const fallbackRows = parseAuctionOcr(fallbackRes.lines, registeredNames)
          if (fallbackRows.some(canFillRow) || (rows.length === 0 && fallbackRows.length > 0)) {
            rows = fallbackRows
            rawText = fallbackRes.text
          }
        }
      }
      if (!request.isLatest(requestId)) return
      const firstFillable = rows.findIndex(canFillRow)
      setDraft({
        previewBlob: blob,
        rows,
        selectedIndex: firstFillable >= 0 ? firstFillable : 0,
        rawText
      })
    } catch (err) {
      if (!request.isLatest(requestId)) return
      setDraft({
        previewBlob: blob,
        rows: [],
        selectedIndex: 0,
        error: userErrorMessage(err, '이미지를 인식하지 못했습니다.')
      })
    } finally {
      if (request.isLatest(requestId)) setBusy(false)
    }
  }

  const activeRow =
    draft && draft.rows.length > 0 ? (draft.rows[draft.selectedIndex] ?? draft.rows[0]) : null
  const activeUnitPrice = activeRow ? pickAuctionUnitPrice(activeRow) : undefined
  const activeEnhancement = activeRow ? describeAuctionEnhancement(activeRow) : null
  const canApply = activeRow !== null && canFillRow(activeRow)

  const fields: OcrBannerField[] | undefined = activeRow
    ? [
        {
          label: '아이템',
          value: rowItemName(activeRow) + (activeRow.nameCorrected ? ' (사전 보정)' : '')
        },
        ...(activeEnhancement
          ? [{ label: '주의', value: `강화됨 (${activeEnhancement})`, tone: 'amber' as const }]
          : []),
        ...(activeUnitPrice !== undefined
          ? [{ label: '시세 (개당)', value: formatMeso(activeUnitPrice), tone: 'amber' as const }]
          : []),
        ...(activeRow.quantity > 1 ? [{ label: '수량', value: `${activeRow.quantity}개` }] : [])
      ]
    : undefined

  return (
    <OcrCaptureModal
      open={open}
      title="아이템 직접 등록 스샷 입력"
      examplePreset="dropCustom"
      busy={busy}
      previewBlob={draft?.previewBlob ?? null}
      statusTone={
        draft?.error
          ? 'error'
          : draft && (draft.rows.length === 0 || !canApply || activeEnhancement)
            ? 'warning'
            : 'info'
      }
      statusMessage={
        draft?.error
          ? draft.error
          : draft && draft.rows.length === 0
            ? '경매장 거래 내역을 찾지 못했습니다.'
            : activeRow && activeUnitPrice === undefined
              ? '개당 시세를 찾지 못했습니다.'
              : activeEnhancement
                ? '강화된 아이템입니다.'
                : draft
                  ? '경매장 시세 인식'
                  : undefined
      }
      fields={fields}
      choices={
        draft && draft.rows.length > 1
          ? draft.rows.map((row, index) => {
              const unitPrice = pickAuctionUnitPrice(row)
              return {
                id: `${row.itemName}-${index}`,
                label: `${row.itemName}${unitPrice !== undefined ? ` (개당 ${formatMeso(unitPrice)})` : ''}${describeAuctionEnhancement(row) ? ' · 강화됨' : ''}`,
                active: index === draft.selectedIndex,
                onSelect: () =>
                  setDraft((prev) => (prev ? { ...prev, selectedIndex: index } : null))
              }
            })
          : undefined
      }
      rawText={draft?.rawText}
      canApply={canApply}
      onImageBlob={handleBlob}
      onReset={reset}
      onApply={() => {
        if (!activeRow || activeUnitPrice === undefined || !canApply) return
        onFill(rowItemName(activeRow), activeUnitPrice)
        reset()
        onClose()
      }}
      onClose={() => {
        reset()
        onClose()
      }}
    />
  )
}
