export const OCR_MAX_IMAGE_BYTES = 10 * 1024 * 1024

export interface OcrBoundingBox {
  x: number
  y: number
  width: number
  height: number
}

export interface OcrWord {
  text: string
  box: OcrBoundingBox
}

export interface OcrLine {
  text: string
  words: OcrWord[]
}

export type OcrErrorCode =
  | 'UNSUPPORTED_OS'
  | 'NO_KO_LANGUAGE_PACK'
  | 'INVALID_IMAGE'
  | 'IMAGE_TOO_LARGE'
  | 'TIMEOUT'
  | 'OCR_FAILED'

export type OcrRecognizeResponse =
  | {
      ok: true
      text: string
      lines: OcrLine[]
      language: string
      durationMs: number
    }
  | {
      ok: false
      code: OcrErrorCode
      message: string
    }
