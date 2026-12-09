import { describe, expect, it } from 'vitest'
import { OCR_MAX_IMAGE_BYTES } from '@shared/ocr'
import { OCR_RESPONSE_PREFIX, parseWorkerResponseLine, validateOcrImageBuffer } from './windowsOcr'

const PNG_HEADER = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00])
const JPG_HEADER = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10])

describe('validateOcrImageBuffer', () => {
  it('accepts valid PNG and JPEG buffers / Uint8Arrays', () => {
    const pngRes = validateOcrImageBuffer(new Uint8Array(PNG_HEADER))
    expect(pngRes.ok).toBe(true)
    if (pngRes.ok) expect(pngRes.ext).toBe('.png')

    const jpgRes = validateOcrImageBuffer(JPG_HEADER)
    expect(jpgRes.ok).toBe(true)
    if (jpgRes.ok) expect(jpgRes.ext).toBe('.jpg')
  })

  it('rejects empty, invalid, and non-image buffers', () => {
    expect(validateOcrImageBuffer(null)).toMatchObject({ ok: false, code: 'INVALID_IMAGE' })
    expect(validateOcrImageBuffer(new Uint8Array(0))).toMatchObject({
      ok: false,
      code: 'INVALID_IMAGE'
    })
    expect(validateOcrImageBuffer(Buffer.from('hello world'))).toMatchObject({
      ok: false,
      code: 'INVALID_IMAGE'
    })
  })

  it('rejects images exceeding 10MB', () => {
    const oversized = Buffer.alloc(OCR_MAX_IMAGE_BYTES + 1)
    PNG_HEADER.copy(oversized, 0)
    expect(validateOcrImageBuffer(oversized)).toMatchObject({
      ok: false,
      code: 'IMAGE_TOO_LARGE'
    })
  })
})

describe('parseWorkerResponseLine', () => {
  it('parses prefixed JSON response lines with word coordinates', () => {
    const line =
      'noise ' +
      OCR_RESPONSE_PREFIX +
      JSON.stringify({
        id: 'req-1',
        ok: true,
        text: '전투 시간 00:00:03',
        language: 'ko',
        durationMs: 22,
        lines: [
          {
            text: '전투 시간',
            words: [
              { text: '전투', box: { x: 10, y: 20, width: 30, height: 14 } },
              { text: '시간', box: { x: 45, y: 20, width: 30, height: 14 } }
            ]
          }
        ]
      }) +
      '\r\n'

    const parsed = parseWorkerResponseLine(line)
    expect(parsed).not.toBeNull()
    expect(parsed?.id).toBe('req-1')
    expect(parsed?.payload).toMatchObject({
      ok: true,
      language: 'ko',
      durationMs: 22
    })
    if (parsed?.payload.ok) {
      expect(parsed.payload.lines[0].words).toHaveLength(2)
      expect(parsed.payload.lines[0].words[0].box.x).toBe(10)
    }
  })

  it('parses structured language pack error', () => {
    const line =
      OCR_RESPONSE_PREFIX +
      JSON.stringify({
        id: 'req-2',
        ok: false,
        code: 'NO_KO_LANGUAGE_PACK',
        message: 'missing ko-KR'
      })
    const parsed = parseWorkerResponseLine(line)
    expect(parsed?.payload).toEqual({
      ok: false,
      code: 'NO_KO_LANGUAGE_PACK',
      message: 'missing ko-KR'
    })
  })

  it('normalizes single-object lines/words emitted by PowerShell 5.1 ConvertTo-Json', () => {
    const line =
      OCR_RESPONSE_PREFIX +
      JSON.stringify({
        id: 'req-single',
        ok: true,
        text: '90',
        language: 'ko',
        durationMs: 12,
        lines: {
          text: '90',
          words: { text: '90', box: { x: 100, y: 50, width: 20, height: 14 } }
        }
      })

    const parsed = parseWorkerResponseLine(line)
    expect(parsed?.payload.ok).toBe(true)
    if (parsed?.payload.ok) {
      expect(parsed.payload.lines).toEqual([
        {
          text: '90',
          words: [{ text: '90', box: { x: 100, y: 50, width: 20, height: 14 } }]
        }
      ])
    }
  })

  it('returns null for unrelated or malformed stdout lines', () => {
    expect(parseWorkerResponseLine('just some debug output')).toBeNull()
    expect(parseWorkerResponseLine(OCR_RESPONSE_PREFIX + '{invalid')).toBeNull()
  })
})
