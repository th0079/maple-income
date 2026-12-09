import { useState } from 'react'
import type { OcrBannerField } from '../components/Common/OcrCaptureTrigger'
import { useNoticeStore } from '../stores/noticeStore'
import { formatMeso } from '../utils/incomeCalculator'
import { formatMesoInput } from '../utils/koreanNumber'
import { recognizeHuntingStatusBlob } from '../utils/ocr/recognizeWithPreprocess'
import { useLatestRequest } from './useLatestRequest'
import { userErrorMessage } from '../utils/ipcErrorMessage'

/** auto: 지금 입력 방식에 맞춰 채운다 · before/after: 사냥 전/후 칸에 채운다 */
export type HuntingOcrPhase = 'auto' | 'before' | 'after'

interface HuntingOcrDraft {
  previewBlob: Blob | null
  statusTone: 'info' | 'warning' | 'error'
  statusMessage?: string
  rawText?: string
  meso?: number
  solErdaFragments?: number
}

type Setter = (value: string) => void

/** 스샷 수치를 채울 사냥 기록 입력란 (사냥 기록 화면·사냥 위젯 공용) */
export interface HuntingOcrInputs {
  /** direct: 획득량을 바로 넣는다 · diff: 사냥 전/후로 넣는다 */
  mode: 'direct' | 'diff'
  meso: string
  setMeso: Setter
  solErda: string
  setSolErda: Setter
  mesoBefore: string
  setMesoBefore: Setter
  mesoAfter: string
  setMesoAfter: Setter
  solErdaBefore: string
  setSolErdaBefore: Setter
  solErdaAfter: string
  setSolErdaAfter: Setter
  /** 조각 수 입력란 최대값 맞춤 */
  clampFragments: (raw: string) => string
}

const PHASE_TITLE: Record<HuntingOcrPhase, string> = {
  auto: '사냥 기록 스샷 입력',
  before: '사냥 전 스샷 입력',
  after: '사냥 후 스샷 입력'
}

const PHASE_STATUS: Record<HuntingOcrPhase, string> = {
  auto: '사냥 수치 인식',
  before: '사냥 전 스샷 인식',
  after: '사냥 후 스샷 인식'
}

/**
 * 인식한 메소·조각 수를 입력란에 채운다.
 * - 사냥 전/후 [스샷]: 그 칸에
 * - [스샷 입력]: 전/후 방식이면 사냥 전이 비어 있을 때 사냥 전, 아니면 사냥 후 · 바로 입력 방식이면 획득량 칸에
 */
export function fillHuntingOcrInputs(
  phase: HuntingOcrPhase,
  draft: { meso?: number; solErdaFragments?: number },
  inputs: HuntingOcrInputs
): void {
  const meso = draft.meso !== undefined ? formatMesoInput(String(draft.meso)) : undefined
  const fragments =
    draft.solErdaFragments !== undefined
      ? inputs.clampFragments(String(draft.solErdaFragments))
      : undefined

  if (phase === 'before' || phase === 'after') {
    if (meso !== undefined) (phase === 'before' ? inputs.setMesoBefore : inputs.setMesoAfter)(meso)
    if (fragments !== undefined) {
      ;(phase === 'before' ? inputs.setSolErdaBefore : inputs.setSolErdaAfter)(fragments)
    }
  } else if (inputs.mode === 'diff') {
    if (meso !== undefined) (inputs.mesoBefore ? inputs.setMesoAfter : inputs.setMesoBefore)(meso)
    if (fragments !== undefined) {
      ;(inputs.solErdaBefore ? inputs.setSolErdaAfter : inputs.setSolErdaBefore)(fragments)
    }
  } else {
    if (meso !== undefined) inputs.setMeso(meso)
    if (fragments !== undefined) inputs.setSolErda(fragments)
  }
}

/**
 * 사냥 스샷(보유 메소·솔 에르다 조각) 인식 → 입력란 채우기. 메소 스샷과 조각 스샷을 연달아 붙여 넣으면 둘 다 모은다.
 * 채운 뒤에는 되돌리기 알림을 띄우고, 저장은 하지 않는다
 */
export function useHuntingOcrDraft(inputs: HuntingOcrInputs): {
  phase: HuntingOcrPhase | null
  open: (phase: HuntingOcrPhase) => void
  close: () => void
  modalProps: {
    open: boolean
    title: string
    examplePreset: 'hunting'
    busy: boolean
    previewBlob: Blob | null
    statusTone?: 'info' | 'warning' | 'error'
    statusMessage?: string
    fields: OcrBannerField[]
    rawText?: string
    canApply: boolean
    onImageBlob: (blob: Blob) => Promise<void>
    onReset: () => void
    onApply: () => void
    onClose: () => void
  }
} {
  const [phase, setPhase] = useState<HuntingOcrPhase | null>(null)
  const [busy, setBusy] = useState(false)
  const [draft, setDraft] = useState<HuntingOcrDraft | null>(null)
  const request = useLatestRequest()

  // 창을 닫거나 초기화하면 진행 중인 인식 결과는 버린다
  const reset = (): void => {
    request.cancel()
    setBusy(false)
    setDraft(null)
  }

  const open = (next: HuntingOcrPhase): void => {
    reset()
    setPhase(next)
  }

  const close = (): void => {
    reset()
    setPhase(null)
  }

  async function handleImageBlob(blob: Blob): Promise<void> {
    if (busy || !phase) return
    const requestId = request.begin()
    const requestPhase = phase
    setBusy(true)
    try {
      const hunting = await recognizeHuntingStatusBlob(blob)
      if (!request.isLatest(requestId)) return
      if (!hunting.ok) {
        setDraft((prev) => ({
          ...prev,
          previewBlob: blob,
          statusTone: 'error',
          statusMessage: hunting.message
        }))
        return
      }

      if (hunting.meso !== undefined || hunting.solErdaFragments !== undefined) {
        // 메소 스샷 + 조각 스샷을 연달아 붙여 넣어도 앞서 읽은 값을 남긴다
        setDraft((prev) => ({
          previewBlob: blob,
          statusTone: 'info',
          statusMessage: PHASE_STATUS[requestPhase],
          rawText: hunting.rawText,
          meso: hunting.meso ?? prev?.meso,
          solErdaFragments: hunting.solErdaFragments ?? prev?.solErdaFragments
        }))
        return
      }

      setDraft((prev) => ({
        ...prev,
        previewBlob: blob,
        statusTone: 'warning',
        statusMessage: '수치를 찾지 못했습니다.',
        rawText: hunting.rawText
      }))
    } catch (err) {
      if (!request.isLatest(requestId)) return
      setDraft((prev) => ({
        ...prev,
        previewBlob: blob,
        statusTone: 'error',
        statusMessage: userErrorMessage(err, '이미지를 인식하지 못했습니다.')
      }))
    } finally {
      if (request.isLatest(requestId)) setBusy(false)
    }
  }

  const fields: OcrBannerField[] = []
  if (draft?.meso !== undefined) {
    fields.push({ label: '메소', value: formatMeso(draft.meso), tone: 'amber' })
  }
  if (draft?.solErdaFragments !== undefined) {
    fields.push({ label: '솔 에르다 조각', value: `${draft.solErdaFragments}개`, tone: 'emerald' })
  }

  const canApply = Boolean(
    draft && (draft.meso !== undefined || draft.solErdaFragments !== undefined)
  )

  function apply(): void {
    if (!draft || !phase || !canApply) return
    const snap = {
      meso: inputs.meso,
      solErda: inputs.solErda,
      mesoBefore: inputs.mesoBefore,
      mesoAfter: inputs.mesoAfter,
      solErdaBefore: inputs.solErdaBefore,
      solErdaAfter: inputs.solErdaAfter
    }
    const { setMeso, setSolErda, setMesoBefore, setMesoAfter, setSolErdaBefore, setSolErdaAfter } =
      inputs
    fillHuntingOcrInputs(phase, draft, inputs)
    close()
    useNoticeStore.getState().pushNotice('스샷 수치를 입력란에 채웠습니다', 'success', {
      label: '되돌리기',
      run: () => {
        setMeso(snap.meso)
        setSolErda(snap.solErda)
        setMesoBefore(snap.mesoBefore)
        setMesoAfter(snap.mesoAfter)
        setSolErdaBefore(snap.solErdaBefore)
        setSolErdaAfter(snap.solErdaAfter)
      }
    })
  }

  return {
    phase,
    open,
    close,
    modalProps: {
      open: phase !== null,
      title: PHASE_TITLE[phase ?? 'auto'],
      examplePreset: 'hunting',
      busy,
      previewBlob: draft?.previewBlob ?? null,
      statusTone: draft?.statusTone,
      statusMessage: draft?.statusMessage,
      fields,
      rawText: draft?.rawText,
      canApply,
      onImageBlob: handleImageBlob,
      onReset: reset,
      onApply: apply,
      onClose: close
    }
  }
}
