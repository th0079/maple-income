import type { OcrRecognizeResponse } from '@shared/ocr'
import { ocrApi } from '../../services/bridge'
import { filterSearchPlaceholderLines, stripSearchPlaceholderText } from './layout'
import { parseHuntingStatusOcr } from './parseHuntingStatus'
import {
  preprocessDetectedMiniErdaFragment,
  preprocessImageForOcr,
  type OcrPreprocessPreset
} from './preprocessImage'

export type OcrSuccessResponse = Extract<OcrRecognizeResponse, { ok: true }>

function sanitizeOcrResponse(res: OcrRecognizeResponse): OcrRecognizeResponse {
  if (!res.ok) return res
  const lines = filterSearchPlaceholderLines(res.lines)
  const text = stripSearchPlaceholderText(res.text)
  return { ...res, lines, text }
}

export interface RunOcrOptions {
  /** Primary preprocessing preset (defaults to `'standard'`). */
  preset?: OcrPreprocessPreset
  /** Optional second-pass preset when first pass fails or yields insufficient fields. */
  fallbackPreset?: OcrPreprocessPreset
  shouldRetry?: (res: OcrSuccessResponse) => boolean
}

/** Preprocesses an image Blob in Renderer Canvas and sends PNG bytes to Main Windows OCR. */
export async function runOcrOnBlob(
  blob: Blob,
  options: RunOcrOptions = {}
): Promise<OcrRecognizeResponse> {
  if (typeof ocrApi?.recognizeImage !== 'function') {
    return {
      ok: false,
      code: 'OCR_FAILED',
      message: 'OCR 브리지를 사용할 수 없습니다.'
    }
  }

  const primaryBytes = await preprocessImageForOcr(blob, options.preset ?? 'standard')
  const primaryResult = sanitizeOcrResponse(await ocrApi.recognizeImage(primaryBytes))

  if (!options.fallbackPreset) {
    return primaryResult
  }

  const needsFallback =
    !primaryResult.ok ||
    primaryResult.lines.length === 0 ||
    (options.shouldRetry ? options.shouldRetry(primaryResult) : false)

  if (!needsFallback) {
    return primaryResult
  }

  const fallbackBytes = await preprocessImageForOcr(blob, options.fallbackPreset)
  const fallbackResult = sanitizeOcrResponse(await ocrApi.recognizeImage(fallbackBytes))
  if (fallbackResult.ok && fallbackResult.lines.length > 0) {
    return fallbackResult
  }
  return primaryResult.ok && primaryResult.lines.length > 0 ? primaryResult : fallbackResult
}

/** Attempts to read an image Blob directly from the system clipboard. */
export async function readImageFromClipboard(): Promise<Blob | null> {
  if (typeof navigator === 'undefined' || !navigator.clipboard?.read) {
    return null
  }
  try {
    const items = await navigator.clipboard.read()
    for (const item of items) {
      const imageType = item.types.find((t) => t.startsWith('image/'))
      if (imageType) {
        return await item.getType(imageType)
      }
    }
    return null
  } catch {
    return null
  }
}

/** Extracts an image file from a React/DOM paste DataTransfer without blocking text paste. */
export function extractImageFromClipboardData(data: DataTransfer | null): Blob | null {
  if (!data) return null
  if (data.items) {
    for (let i = 0; i < data.items.length; i++) {
      const item = data.items[i]
      if (item.kind === 'file' && item.type.startsWith('image/')) {
        const file = item.getAsFile()
        if (file) return file
      }
    }
  }
  if (data.files) {
    for (let i = 0; i < data.files.length; i++) {
      const file = data.files[i]
      if (file.type.startsWith('image/')) {
        return file
      }
    }
  }
  return null
}

export type HuntingBlobOcrResult =
  | {
      ok: true
      meso?: number
      solErdaFragments?: number
      rawText: string
    }
  | {
      ok: false
      message: string
    }

const UNSUPPORTED_HUNTING_UI_REGEX =
  /전투\s*시간|총합\s*[대데]미지|구매\s*완료|판매\s*완료|물품\s*수령|대금\s*수령/

/** Runs the 3-pass hunting status OCR pipeline (standard + miniErdaRight + miniErda fallback). */
export async function recognizeHuntingStatusBlob(blob: Blob): Promise<HuntingBlobOcrResult> {
  const ocrRes = await runOcrOnBlob(blob)
  if (!ocrRes.ok) {
    return { ok: false, message: ocrRes.message }
  }

  const hunting = parseHuntingStatusOcr(ocrRes.lines, ocrRes.text)
  let combinedRawText = ocrRes.text

  // 미니 솔 에르다 창은 인벤토리 메소와 한 화면에 같이 찍힌 경우에도 조각 칸을 별도 크롭해 추출
  if (hunting.solErdaFragments === undefined && !UNSUPPORTED_HUNTING_UI_REGEX.test(ocrRes.text)) {
    if (hunting.meso !== undefined) {
      const detectedBytes = await preprocessDetectedMiniErdaFragment(blob)
      if (detectedBytes) {
        const fragRes = sanitizeOcrResponse(await ocrApi.recognizeImage(detectedBytes))
        if (fragRes.ok && fragRes.text.trim() && !/[가-힣]/.test(fragRes.text)) {
          const fragParsed = parseHuntingStatusOcr(fragRes.lines, fragRes.text, {
            expectTarget: 'fragment'
          })
          if (fragParsed.solErdaFragments !== undefined) {
            hunting.solErdaFragments = fragParsed.solErdaFragments
            combinedRawText = ocrRes.text.trim()
              ? `${ocrRes.text}\n[조각 영역] ${fragRes.text}`
              : fragRes.text
          }
        }
      }
    } else {
      const rightRes = await runOcrOnBlob(blob, { preset: 'miniErdaRight' })
      if (rightRes.ok && rightRes.text.trim() && !/[가-힣]/.test(rightRes.text)) {
        const rightParsed = parseHuntingStatusOcr(rightRes.lines, rightRes.text, {
          expectTarget: 'fragment'
        })
        if (rightParsed.solErdaFragments !== undefined) {
          hunting.solErdaFragments = rightParsed.solErdaFragments
          combinedRawText = ocrRes.text.trim()
            ? `${ocrRes.text}\n[조각 영역] ${rightRes.text}`
            : rightRes.text
        }
      }

      if (hunting.solErdaFragments === undefined) {
        const miniRes = await runOcrOnBlob(blob, { preset: 'miniErda' })
        if (miniRes.ok) {
          const miniParsed = parseHuntingStatusOcr(miniRes.lines, miniRes.text)
          if (miniParsed.solErdaFragments !== undefined) {
            hunting.solErdaFragments = miniParsed.solErdaFragments
            combinedRawText = miniRes.text || combinedRawText
          }
        }
      }
    }
  }

  return {
    ok: true,
    meso: hunting.meso,
    solErdaFragments: hunting.solErdaFragments,
    rawText: combinedRawText
  }
}
