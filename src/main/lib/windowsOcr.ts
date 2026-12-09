import { spawn, type ChildProcessWithoutNullStreams } from 'child_process'
import { randomUUID } from 'crypto'
import { unlink, writeFile } from 'fs/promises'
import { tmpdir } from 'os'
import { join } from 'path'
import { createLogger } from './logger'
import {
  OCR_MAX_IMAGE_BYTES,
  type OcrErrorCode,
  type OcrLine,
  type OcrRecognizeResponse
} from '@shared/ocr'

const logger = createLogger('windowsOcr')

export const OCR_RESPONSE_PREFIX = '__MAPLE_OCR__'
const OCR_REQUEST_TIMEOUT_MS = 15_000
const OCR_WORKER_IDLE_MS = 60_000

const PNG_MAGIC = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]

export type ValidatedOcrImage =
  | { ok: true; buffer: Buffer; ext: '.png' | '.jpg' }
  | { ok: false; code: OcrErrorCode; message: string }

/** Validates raw IPC image bytes (PNG/JPEG signature and 10MB cap). */
export function validateOcrImageBuffer(input: unknown): ValidatedOcrImage {
  let buffer: Buffer | null = null
  if (Buffer.isBuffer(input)) {
    buffer = input
  } else if (input instanceof Uint8Array) {
    buffer = Buffer.from(input.buffer, input.byteOffset, input.byteLength)
  } else if (input instanceof ArrayBuffer) {
    buffer = Buffer.from(input)
  }

  if (!buffer || buffer.byteLength === 0) {
    return {
      ok: false,
      code: 'INVALID_IMAGE',
      message: '올바른 이미지 데이터가 아닙니다.'
    }
  }

  if (buffer.byteLength > OCR_MAX_IMAGE_BYTES) {
    return {
      ok: false,
      code: 'IMAGE_TOO_LARGE',
      message: '이미지 용량이 너무 큽니다 (최대 10MB).'
    }
  }

  const isPng =
    buffer.byteLength >= PNG_MAGIC.length && PNG_MAGIC.every((b, idx) => buffer![idx] === b)
  if (isPng) {
    return { ok: true, buffer, ext: '.png' }
  }

  const isJpeg =
    buffer.byteLength >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff
  if (isJpeg) {
    return { ok: true, buffer, ext: '.jpg' }
  }

  return {
    ok: false,
    code: 'INVALID_IMAGE',
    message: 'PNG 또는 JPEG 이미지만 인식할 수 있습니다.'
  }
}

/** Parses one prefixed JSON response line emitted by the OCR worker. */
export function parseWorkerResponseLine(
  line: string,
  prefix: string = OCR_RESPONSE_PREFIX
): { id: string; payload: OcrRecognizeResponse } | null {
  const clean = line.replace(/[\r\n]+$/, '')
  const idx = clean.indexOf(prefix)
  if (idx === -1) return null
  const jsonPart = clean.slice(idx + prefix.length).trim()
  if (!jsonPart) return null

  try {
    const parsed = JSON.parse(jsonPart) as {
      id?: unknown
      ok?: unknown
      code?: unknown
      message?: unknown
      text?: unknown
      lines?: unknown
      language?: unknown
      durationMs?: unknown
    }
    if (typeof parsed.id !== 'string' || typeof parsed.ok !== 'boolean') {
      return null
    }

    if (!parsed.ok) {
      return {
        id: parsed.id,
        payload: {
          ok: false,
          code: isOcrErrorCode(parsed.code) ? parsed.code : 'OCR_FAILED',
          message:
            typeof parsed.message === 'string' && parsed.message
              ? parsed.message
              : '이미지 텍스트를 인식하지 못했습니다.'
        }
      }
    }

    const lines = normalizeOcrLines(parsed.lines)
    const text = typeof parsed.text === 'string' ? parsed.text : lines.map((l) => l.text).join('\n')
    return {
      id: parsed.id,
      payload: {
        ok: true,
        text,
        lines,
        language: typeof parsed.language === 'string' ? parsed.language : 'ko',
        durationMs: typeof parsed.durationMs === 'number' ? parsed.durationMs : 0
      }
    }
  } catch {
    return null
  }
}

function isOcrErrorCode(value: unknown): value is OcrErrorCode {
  return (
    value === 'UNSUPPORTED_OS' ||
    value === 'NO_KO_LANGUAGE_PACK' ||
    value === 'INVALID_IMAGE' ||
    value === 'IMAGE_TOO_LARGE' ||
    value === 'TIMEOUT' ||
    value === 'OCR_FAILED'
  )
}

function normalizeArrayOrSingle(value: unknown): unknown[] {
  if (Array.isArray(value)) return value
  if (value && typeof value === 'object') return [value]
  return []
}

function normalizeOcrLines(raw: unknown): OcrLine[] {
  const rawList = normalizeArrayOrSingle(raw)
  if (rawList.length === 0) return []
  const result: OcrLine[] = []
  for (const item of rawList) {
    if (!item || typeof item !== 'object') continue
    const obj = item as { text?: unknown; words?: unknown }
    const words = normalizeArrayOrSingle(obj.words)
      .filter((w): w is Record<string, unknown> => Boolean(w && typeof w === 'object'))
      .map((w) => {
        const boxObj = w.box && typeof w.box === 'object' ? (w.box as Record<string, unknown>) : {}
        return {
          text: typeof w.text === 'string' ? w.text : '',
          box: {
            x: Number(boxObj.x) || 0,
            y: Number(boxObj.y) || 0,
            width: Number(boxObj.width) || 0,
            height: Number(boxObj.height) || 0
          }
        }
      })
      .filter((w) => w.text.length > 0)
    const text = typeof obj.text === 'string' ? obj.text : words.map((w) => w.text).join(' ')
    if (text.trim().length > 0 || words.length > 0) {
      result.push({ text, words })
    }
  }
  return result
}

const POWERSHELL_WORKER_SCRIPT = `
$ProgressPreference = 'SilentlyContinue'
[Console]::InputEncoding = [System.Text.Encoding]::UTF8
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
$OutputEncoding = [System.Text.Encoding]::UTF8

Add-Type -AssemblyName System.Runtime.WindowsRuntime
$null = [Windows.Storage.StorageFile, Windows.Storage, ContentType=WindowsRuntime]
$null = [Windows.Graphics.Imaging.BitmapDecoder, Windows.Graphics.Imaging, ContentType=WindowsRuntime]
$null = [Windows.Graphics.Imaging.SoftwareBitmap, Windows.Graphics.Imaging, ContentType=WindowsRuntime]
$null = [Windows.Media.Ocr.OcrEngine, Windows.Foundation, ContentType=WindowsRuntime]
$null = [Windows.Globalization.Language, Windows.Globalization, ContentType=WindowsRuntime]

$asTaskGeneric = ([System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object {
  $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation\`1'
})[0]

function Await-WinRt($WinRtTask, $ResultType) {
  $asTask = $asTaskGeneric.MakeGenericMethod($ResultType)
  $netTask = $asTask.Invoke($null, @($WinRtTask))
  $netTask.Wait(-1) | Out-Null
  return $netTask.Result
}

$koLang = [Windows.Globalization.Language]::new('ko-KR')
$koSupported = [Windows.Media.Ocr.OcrEngine]::IsLanguageSupported($koLang)
$engine = $null
if ($koSupported) {
  $engine = [Windows.Media.Ocr.OcrEngine]::TryCreateFromLanguage($koLang)
}

function Write-OcrResult($obj) {
  $json = $obj | ConvertTo-Json -Compress -Depth 6
  [Console]::Out.WriteLine('${OCR_RESPONSE_PREFIX}' + $json)
  [Console]::Out.Flush()
}

while (($rawLine = [Console]::In.ReadLine()) -ne $null) {
  if ([string]::IsNullOrWhiteSpace($rawLine)) { continue }
  $reqId = ''
  try {
    $req = $rawLine | ConvertFrom-Json
    $reqId = [string]$req.id
    $imgPath = [System.IO.Path]::GetFullPath([string]$req.path)

    if (-not $koSupported -or $null -eq $engine) {
      Write-OcrResult @{
        id = $reqId
        ok = $false
        code = 'NO_KO_LANGUAGE_PACK'
        message = '한국어 OCR 언어 팩이 설치되어 있지 않습니다. Windows 설정 → 시간 및 언어 → 언어에서 한국어 팩을 설치하세요.'
      }
      continue
    }

    $sw = [System.Diagnostics.Stopwatch]::StartNew()
    $stream = $null
    $bitmap = $null
    try {
      $file = Await-WinRt ([Windows.Storage.StorageFile]::GetFileFromPathAsync($imgPath)) ([Windows.Storage.StorageFile])
      $stream = Await-WinRt ($file.OpenAsync([Windows.Storage.FileAccessMode]::Read)) ([Windows.Storage.Streams.IRandomAccessStream])
      $decoder = Await-WinRt ([Windows.Graphics.Imaging.BitmapDecoder]::CreateAsync($stream)) ([Windows.Graphics.Imaging.BitmapDecoder])
      $bitmap = Await-WinRt ($decoder.GetSoftwareBitmapAsync()) ([Windows.Graphics.Imaging.SoftwareBitmap])
      $ocrRes = Await-WinRt ($engine.RecognizeAsync($bitmap)) ([Windows.Media.Ocr.OcrResult])
      $sw.Stop()

      $lineItems = New-Object System.Collections.ArrayList
      foreach ($l in $ocrRes.Lines) {
        $wordItems = New-Object System.Collections.ArrayList
        foreach ($w in $l.Words) {
          $r = $w.BoundingRect
          [void]$wordItems.Add(@{
            text = [string]$w.Text
            box = @{
              x = [int][Math]::Round($r.X)
              y = [int][Math]::Round($r.Y)
              width = [int][Math]::Round($r.Width)
              height = [int][Math]::Round($r.Height)
            }
          })
        }
        [void]$lineItems.Add(@{
          text = [string]$l.Text
          words = $wordItems
        })
      }

      Write-OcrResult @{
        id = $reqId
        ok = $true
        text = [string]$ocrRes.Text
        lines = $lineItems
        language = [string]$engine.RecognizerLanguage.LanguageTag
        durationMs = [int]$sw.ElapsedMilliseconds
      }
    } finally {
      if ($null -ne $bitmap) { $bitmap.Dispose() }
      if ($null -ne $stream) { $stream.Dispose() }
    }
  } catch {
    Write-OcrResult @{
      id = $reqId
      ok = $false
      code = 'OCR_FAILED'
      message = '이미지 텍스트를 인식하는 중 오류가 발생했습니다.'
    }
  }
}
`.trim()

interface PendingRequest {
  id: string
  resolve: (res: OcrRecognizeResponse) => void
  timer: NodeJS.Timeout
}

class WindowsOcrWorker {
  private proc: ChildProcessWithoutNullStreams | null = null
  private stdoutBuffer = ''
  private pending: PendingRequest | null = null
  private idleTimer: NodeJS.Timeout | null = null
  private queue: Promise<unknown> = Promise.resolve()

  private clearIdleTimer(): void {
    if (this.idleTimer) {
      clearTimeout(this.idleTimer)
      this.idleTimer = null
    }
  }

  private scheduleIdleShutdown(): void {
    this.clearIdleTimer()
    this.idleTimer = setTimeout(() => {
      this.killWorker()
    }, OCR_WORKER_IDLE_MS)
    this.idleTimer.unref()
  }

  private ensureWorker(): ChildProcessWithoutNullStreams {
    if (this.proc && !this.proc.killed && this.proc.exitCode === null) {
      return this.proc
    }

    const encoded = Buffer.from(POWERSHELL_WORKER_SCRIPT, 'utf16le').toString('base64')
    const proc = spawn(
      'powershell.exe',
      ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-EncodedCommand', encoded],
      {
        windowsHide: true,
        stdio: ['pipe', 'pipe', 'pipe']
      }
    )

    this.stdoutBuffer = ''
    proc.stdout.setEncoding('utf8')
    proc.stdout.on('data', (chunk: string) => {
      this.stdoutBuffer += chunk
      let newlineIdx = this.stdoutBuffer.indexOf('\n')
      while (newlineIdx !== -1) {
        const line = this.stdoutBuffer.slice(0, newlineIdx)
        this.stdoutBuffer = this.stdoutBuffer.slice(newlineIdx + 1)
        this.handleStdoutLine(line)
        newlineIdx = this.stdoutBuffer.indexOf('\n')
      }
    })

    proc.stderr.setEncoding('utf8')
    proc.stderr.on('data', (chunk: string) => {
      const trimmed = chunk.trim()
      if (!trimmed || trimmed.startsWith('#< CLIXML') || trimmed.startsWith('<Objs ')) return
      logger.warn('[windowsOcr] powershell stderr:', trimmed)
    })

    proc.on('exit', (code) => {
      if (this.proc === proc) {
        this.proc = null
      }
      if (this.pending) {
        const active = this.pending
        this.pending = null
        clearTimeout(active.timer)
        active.resolve({
          ok: false,
          code: 'OCR_FAILED',
          message: `OCR 프로세스가 종료되었습니다 (${code ?? 'unknown'}).`
        })
      }
    })

    proc.on('error', (err) => {
      logger.error('[windowsOcr] spawn error:', err)
      if (this.proc === proc) {
        this.proc = null
      }
      if (this.pending) {
        const active = this.pending
        this.pending = null
        clearTimeout(active.timer)
        active.resolve({
          ok: false,
          code: 'OCR_FAILED',
          message: 'Windows OCR 엔진을 실행하지 못했습니다.'
        })
      }
    })

    this.proc = proc
    return proc
  }

  private handleStdoutLine(line: string): void {
    const parsed = parseWorkerResponseLine(line)
    if (!parsed) return
    if (!this.pending || (parsed.id && parsed.id !== this.pending.id)) return
    const active = this.pending
    this.pending = null
    clearTimeout(active.timer)
    this.scheduleIdleShutdown()
    active.resolve(parsed.payload)
  }

  private killWorker(): void {
    this.clearIdleTimer()
    const proc = this.proc
    this.proc = null
    if (proc && !proc.killed) {
      try {
        proc.kill()
      } catch {
        // 프로세스가 이미 종료된 경우 무시
      }
    }
  }

  private runFile(filePath: string): Promise<OcrRecognizeResponse> {
    this.clearIdleTimer()
    return new Promise<OcrRecognizeResponse>((resolve) => {
      const id = randomUUID()
      const timer = setTimeout(() => {
        if (this.pending?.id === id) {
          this.pending = null
        }
        this.killWorker()
        resolve({
          ok: false,
          code: 'TIMEOUT',
          message: '이미지 인식 시간이 초과되었습니다. 다시 시도해 주세요.'
        })
      }, OCR_REQUEST_TIMEOUT_MS)

      this.pending = { id, resolve, timer }

      try {
        const proc = this.ensureWorker()
        const payload = `${JSON.stringify({ id, path: filePath })}\n`
        proc.stdin.write(payload, 'utf8')
      } catch (err) {
        logger.error('[windowsOcr] write stdin error:', err)
        if (this.pending?.id === id) {
          this.pending = null
        }
        clearTimeout(timer)
        this.killWorker()
        resolve({
          ok: false,
          code: 'OCR_FAILED',
          message: 'Windows OCR 요청 전송에 실패했습니다.'
        })
      }
    })
  }

  recognize(buffer: Buffer, ext: '.png' | '.jpg'): Promise<OcrRecognizeResponse> {
    const run = this.queue.then(async () => {
      const tempPath = join(tmpdir(), `maple-income-ocr-${randomUUID()}${ext}`)
      try {
        await writeFile(tempPath, buffer)
        return await this.runFile(tempPath)
      } catch (err) {
        logger.error('[windowsOcr] temp file error:', err)
        return {
          ok: false,
          code: 'OCR_FAILED',
          message: '임시 이미지 파일을 처리하지 못했습니다.'
        } satisfies OcrRecognizeResponse
      } finally {
        await unlink(tempPath).catch(() => undefined)
      }
    })
    this.queue = run.catch(() => undefined)
    return run
  }

  dispose(): void {
    if (this.pending) {
      const active = this.pending
      this.pending = null
      clearTimeout(active.timer)
      active.resolve({
        ok: false,
        code: 'OCR_FAILED',
        message: '앱 종료로 OCR 요청이 중단되었습니다.'
      })
    }
    this.killWorker()
  }
}

const worker = new WindowsOcrWorker()

/** Runs Windows.Media.Ocr (ko-KR) on validated PNG/JPEG bytes. */
export async function recognizeImageWithWindowsOcr(input: unknown): Promise<OcrRecognizeResponse> {
  if (process.platform !== 'win32') {
    return {
      ok: false,
      code: 'UNSUPPORTED_OS',
      message: '이미지 자동 인식은 Windows에서만 사용할 수 있습니다.'
    }
  }

  const validated = validateOcrImageBuffer(input)
  if (!validated.ok) {
    return {
      ok: false,
      code: validated.code,
      message: validated.message
    }
  }

  return worker.recognize(validated.buffer, validated.ext)
}

/** Terminates any idle background PowerShell OCR worker process. */
export function disposeOcrWorker(): void {
  worker.dispose()
}
