import { handleTrusted } from './trustedIpc'
import { recognizeImageWithWindowsOcr } from '../lib/windowsOcr'

/** Registers trusted IPC handlers for built-in Windows OCR recognition. */
export function registerOcrHandlers(): void {
  handleTrusted('ocr:recognize-image', (_event, imageBytes: unknown) => {
    return recognizeImageWithWindowsOcr(imageBytes)
  })
}
