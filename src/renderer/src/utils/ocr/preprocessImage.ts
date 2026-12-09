export type OcrPreprocessPreset = 'standard' | 'auction' | 'miniErda' | 'miniErdaRight'

const MAX_CANVAS_EDGE = 3200
const STANDARD_PAD = 24
const MINI_ERDA_PAD = 40

/** Samples pixel luminance across the canvas (excluding padding) to detect dark UI backgrounds. */
export function isDarkBackground(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  pad: number
): boolean {
  const xStart = Math.min(pad, width)
  const xEnd = Math.max(xStart, width - pad)
  const yStart = Math.min(pad, height)
  const yEnd = Math.max(yStart, height - pad)
  const stepX = Math.max(1, Math.floor((xEnd - xStart) / 40))
  const stepY = Math.max(1, Math.floor((yEnd - yStart) / 40))

  let sumLuma = 0
  let count = 0
  for (let y = yStart; y < yEnd; y += stepY) {
    for (let x = xStart; x < xEnd; x += stepX) {
      const idx = (y * width + x) * 4
      sumLuma += 0.299 * data[idx] + 0.587 * data[idx + 1] + 0.114 * data[idx + 2]
      count++
    }
  }
  return count > 0 ? sumLuma / count < 128 : false
}

/** Converts pixels to high-contrast dark-on-white grayscale for Windows.Media.Ocr. */
export function transformOcrPixels(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  pad: number,
  invert: boolean,
  mode: 'maxChannel' | 'luma' | 'minChannel',
  contrast: number
): void {
  const xStart = Math.min(pad, width)
  const xEnd = Math.max(xStart, width - pad)
  const yStart = Math.min(pad, height)
  const yEnd = Math.max(yStart, height - pad)

  for (let y = yStart; y < yEnd; y++) {
    const rowOff = y * width * 4
    for (let x = xStart; x < xEnd; x++) {
      const idx = rowOff + x * 4
      const r = data[idx]
      const g = data[idx + 1]
      const b = data[idx + 2]
      let luma =
        mode === 'maxChannel'
          ? Math.max(r, g, b)
          : mode === 'minChannel'
            ? Math.min(r, g, b)
            : 0.299 * r + 0.587 * g + 0.114 * b
      if (invert) {
        luma = 255 - luma
      }
      const stretched = (luma - 128) * contrast + 128
      const clamped = stretched <= 0 ? 0 : stretched >= 255 ? 255 : Math.round(stretched)
      data[idx] = clamped
      data[idx + 1] = clamped
      data[idx + 2] = clamped
      data[idx + 3] = 255
    }
  }
}

/** Masks a bright square item-icon box on the left edge of dark Auction rows so Windows OCR won't merge it with text. */
export function maskAuctionIconBox(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  pad: number
): boolean {
  const innerW = width - pad * 2
  const innerH = height - pad * 2
  if (innerW < 120 || innerH < 24 || !isDarkBackground(data, width, height, pad)) {
    return false
  }

  const maxScanCol = Math.min(Math.floor(innerW * 0.18), 320)
  const stepY = Math.max(1, Math.floor(innerH / 120))
  const brightRatios = new Float32Array(maxScanCol)

  for (let col = 0; col < maxScanCol; col++) {
    const x = pad + col
    let brightCount = 0
    let totalCount = 0
    for (let row = 0; row < innerH; row += stepY) {
      const idx = ((pad + row) * width + x) * 4
      const luma = 0.299 * data[idx] + 0.587 * data[idx + 1] + 0.114 * data[idx + 2]
      if (luma > 115) brightCount++
      totalCount++
    }
    brightRatios[col] = totalCount > 0 ? brightCount / totalCount : 0
  }

  const startLimit = Math.min(maxScanCol - 1, Math.max(24, Math.floor(innerW * 0.03)))
  let boxStartCol = -1
  for (let col = 0; col <= startLimit; col++) {
    if (brightRatios[col] >= 0.45) {
      boxStartCol = col
      break
    }
  }
  if (boxStartCol < 0) return false

  let boxEndCol = boxStartCol
  let dipRun = 0
  for (let col = boxStartCol + 1; col < maxScanCol; col++) {
    if (brightRatios[col] >= 0.45) {
      boxEndCol = col
      dipRun = 0
    } else if (dipRun < 2) {
      dipRun++
    } else {
      break
    }
  }

  const boxWidth = boxEndCol - boxStartCol + 1
  if (boxWidth < Math.max(30, Math.floor(innerW * 0.025))) {
    return false
  }

  const gapStart = boxEndCol + 2
  const gapEnd = Math.min(innerW - 1, boxEndCol + Math.max(6, Math.round(boxWidth * 0.1)))
  if (gapEnd < gapStart || gapEnd >= maxScanCol) return false

  let gapRatioSum = 0
  for (let col = gapStart; col <= gapEnd; col++) {
    gapRatioSum += brightRatios[col]
  }
  if (gapRatioSum / (gapEnd - gapStart + 1) >= 0.2) {
    return false
  }

  const gapCol = Math.min(innerW - 1, boxEndCol + Math.max(4, Math.round(boxWidth * 0.08)))
  const gapX = pad + gapCol
  let sumR = 0
  let sumG = 0
  let sumB = 0
  let bgCount = 0
  for (let row = 0; row < innerH; row += stepY) {
    const idx = ((pad + row) * width + gapX) * 4
    const r = data[idx]
    const g = data[idx + 1]
    const b = data[idx + 2]
    if (0.299 * r + 0.587 * g + 0.114 * b < 90) {
      sumR += r
      sumG += g
      sumB += b
      bgCount++
    }
  }

  const bgR = bgCount > 0 ? Math.round(sumR / bgCount) : 48
  const bgG = bgCount > 0 ? Math.round(sumG / bgCount) : 56
  const bgB = bgCount > 0 ? Math.round(sumB / bgCount) : 64
  const paintEndX = pad + Math.min(innerW - 1, boxEndCol + 3)

  for (let y = pad; y < height - pad; y++) {
    const rowOff = y * width * 4
    for (let x = pad; x <= paintEndX; x++) {
      const idx = rowOff + x * 4
      data[idx] = bgR
      data[idx + 1] = bgG
      data[idx + 2] = bgB
      data[idx + 3] = 255
    }
  }

  return true
}

/** Returns the tight bounding box of pure white digit-core pixels (`min(R,G,B) >= threshold`). */
export function findWhiteCoreBounds(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  threshold = 140
): { x: number; y: number; width: number; height: number } | null {
  let minX = width
  let minY = height
  let maxX = -1
  let maxY = -1

  for (let y = 0; y < height; y++) {
    const rowOff = y * width * 4
    for (let x = 0; x < width; x++) {
      const idx = rowOff + x * 4
      const m = Math.min(data[idx], data[idx + 1], data[idx + 2])
      if (m >= threshold) {
        if (x < minX) minX = x
        if (y < minY) minY = y
        if (x > maxX) maxX = x
        if (y > maxY) maxY = y
      }
    }
  }

  if (maxX < minX || maxY < minY) return null
  return {
    x: minX,
    y: minY,
    width: maxX - minX + 1,
    height: maxY - minY + 1
  }
}

function isMiniErdaVioletGlow(r: number, g: number, b: number): boolean {
  return b >= 160 && b - g >= 55 && r >= 70
}

/** Locates the right-side fragment digit box inside a Mini Sol Erda window at arbitrary screen coordinates. */
export function findMiniErdaFragmentBounds(
  data: Uint8ClampedArray,
  width: number,
  height: number
): { x: number; y: number; width: number; height: number } | null {
  if (width < 40 || height < 12) return null

  const violetRows = new Int32Array(height)
  for (let y = 0; y < height; y++) {
    const rowOff = y * width * 4
    let count = 0
    for (let x = 0; x < width; x++) {
      const idx = rowOff + x * 4
      if (isMiniErdaVioletGlow(data[idx], data[idx + 1], data[idx + 2])) {
        count++
      }
    }
    violetRows[y] = count
  }

  const bands: Array<{ y0: number; y1: number }> = []
  let inBand = false
  let bandStart = 0
  for (let y = 0; y < height; y++) {
    if (violetRows[y] >= 6) {
      if (!inBand) {
        inBand = true
        bandStart = y
      }
    } else if (inBand) {
      bands.push({ y0: bandStart, y1: y - 1 })
      inBand = false
    }
  }
  if (inBand) {
    bands.push({ y0: bandStart, y1: height - 1 })
  }

  const colHas = new Uint8Array(width)

  for (let bi = bands.length - 1; bi >= 0; bi--) {
    const { y0, y1 } = bands[bi]
    const bandHeight = y1 - y0 + 1
    if (bandHeight < 6 || bandHeight > 28) continue

    colHas.fill(0)
    for (let x = 0; x < width; x++) {
      for (let y = y0; y <= y1; y++) {
        const idx = (y * width + x) * 4
        if (isMiniErdaVioletGlow(data[idx], data[idx + 1], data[idx + 2])) {
          colHas[x] = 1
          break
        }
      }
    }

    const bridgeGap = Math.max(8, Math.round(bandHeight))
    const runs: Array<{ start: number; end: number }> = []
    let inRun = false
    let runStart = 0
    let gap = 0
    for (let x = 0; x < width; x++) {
      if (colHas[x]) {
        if (!inRun) {
          inRun = true
          runStart = x
        }
        gap = 0
      } else if (inRun) {
        gap++
        if (gap > bridgeGap) {
          const end = x - gap
          if (end - runStart + 1 >= 4) {
            runs.push({ start: runStart, end })
          }
          inRun = false
        }
      }
    }
    if (inRun) {
      const end = width - 1 - gap
      if (end - runStart + 1 >= 4) {
        runs.push({ start: runStart, end })
      }
    }

    const minLeftW = bandHeight * 3.0
    const maxRightW = Math.ceil(bandHeight * 8)
    const minGap = Math.floor(bandHeight * 1.5)
    const maxGap = Math.ceil(bandHeight * 12)
    const midY = Math.floor((y0 + y1) / 2)

    for (let li = 0; li < runs.length - 1; li++) {
      const left = runs[li]
      if (left.end - left.start + 1 < minLeftW) continue

      const right = runs[li + 1]
      const rightW = right.end - right.start + 1
      if (rightW < 4 || rightW > maxRightW) continue

      const horizGap = right.start - left.end - 1
      if (horizGap < minGap || horizGap > maxGap) continue

      // Gap between gauge pill and fragment pill must be predominantly dark UI chrome
      let gapDarkCount = 0
      let gapTotal = 0
      for (let gx = left.end + 1; gx < right.start; gx++) {
        const idx = (midY * width + gx) * 4
        const luma = 0.299 * data[idx] + 0.587 * data[idx + 1] + 0.114 * data[idx + 2]
        if (luma < 75) gapDarkCount++
        gapTotal++
      }
      if (gapTotal === 0 || gapDarkCount / gapTotal < 0.6) continue

      // Fragment digits must contain bright white core pixels inside the purple outline
      let whiteCoreCount = 0
      for (let y = y0; y <= y1; y++) {
        const rowOff = y * width * 4
        for (let x = right.start; x <= right.end; x++) {
          const idx = rowOff + x * 4
          if (Math.min(data[idx], data[idx + 1], data[idx + 2]) >= 140) {
            whiteCoreCount++
            if (whiteCoreCount >= 4) break
          }
        }
        if (whiteCoreCount >= 4) break
      }
      if (whiteCoreCount < 4) continue

      return { x: right.start, y: y0, width: rightW, height: bandHeight }
    }
  }

  return null
}

async function renderMiniErdaFragmentCrop(
  source: CanvasImageSource,
  srcW: number,
  srcH: number,
  bounds: { x: number; y: number; width: number; height: number }
): Promise<Uint8Array> {
  const margin = 4
  const cropX = Math.max(0, bounds.x - margin)
  const cropY = Math.max(0, bounds.y - margin)
  const right = Math.min(srcW, bounds.x + bounds.width + margin)
  const bottom = Math.min(srcH, bounds.y + bounds.height + margin)
  const cropW = Math.max(1, right - cropX)
  const cropH = Math.max(1, bottom - cropY)
  const pad = MINI_ERDA_PAD
  const scaleX = 4
  const scaleY = 5

  const maxDrawEdge = MAX_CANVAS_EDGE - pad * 2
  const clampRatio = Math.min(
    1,
    maxDrawEdge / Math.max(1, cropW * scaleX),
    maxDrawEdge / Math.max(1, cropH * scaleY)
  )
  const drawW = Math.max(1, Math.round(cropW * scaleX * clampRatio))
  const drawH = Math.max(1, Math.round(cropH * scaleY * clampRatio))

  const canvas = document.createElement('canvas')
  canvas.width = drawW + pad * 2
  canvas.height = drawH + pad * 2
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  if (!ctx) {
    throw new Error('Canvas 2D 컨텍스트를 생성하지 못했습니다.')
  }

  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.imageSmoothingEnabled = true
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(source, cropX, cropY, cropW, cropH, pad, pad, drawW, drawH)

  const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height)
  transformOcrPixels(imgData.data, canvas.width, canvas.height, pad, true, 'minChannel', 1.8)
  ctx.putImageData(imgData, 0, 0)
  return await canvasToPngBytes(canvas)
}

/** Detects a Mini Sol Erda window inside a larger hunting screenshot and returns the preprocessed fragment crop, or null if absent. */
export async function preprocessDetectedMiniErdaFragment(blob: Blob): Promise<Uint8Array | null> {
  const decoded = await decodeImageBlob(blob)
  try {
    const srcW = Math.max(1, decoded.width)
    const srcH = Math.max(1, decoded.height)
    const probeCanvas = document.createElement('canvas')
    probeCanvas.width = srcW
    probeCanvas.height = srcH
    const probeCtx = probeCanvas.getContext('2d', { willReadFrequently: true })
    if (!probeCtx) return null
    probeCtx.drawImage(decoded.source, 0, 0, srcW, srcH)
    const probeData = probeCtx.getImageData(0, 0, srcW, srcH).data
    const detected = findMiniErdaFragmentBounds(probeData, srcW, srcH)
    if (!detected) return null
    return await renderMiniErdaFragmentCrop(decoded.source, srcW, srcH, detected)
  } finally {
    decoded.release()
  }
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result)
      } else {
        reject(new Error('이미지를 불러오지 못했습니다.'))
      }
    }
    reader.onerror = () => reject(new Error('이미지를 불러오지 못했습니다.'))
    reader.readAsDataURL(blob)
  })
}

async function decodeImageBlob(blob: Blob): Promise<{
  source: CanvasImageSource
  width: number
  height: number
  release: () => void
}> {
  if (typeof createImageBitmap === 'function') {
    const bitmap = await createImageBitmap(blob)
    return {
      source: bitmap,
      width: bitmap.width,
      height: bitmap.height,
      release: () => bitmap.close()
    }
  }

  // CSP(img-src)가 blob:을 허용하지 않으므로 data URL로 읽는다
  const dataUrl = await blobToDataUrl(blob)
  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image()
    el.onload = () => resolve(el)
    el.onerror = () => reject(new Error('이미지를 불러오지 못했습니다.'))
    el.src = dataUrl
  })
  return {
    source: img,
    width: img.naturalWidth || img.width,
    height: img.naturalHeight || img.height,
    release: () => {}
  }
}

function canvasToPngBytes(canvas: HTMLCanvasElement): Promise<Uint8Array> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((pngBlob) => {
      if (!pngBlob) {
        reject(new Error('이미지 전처리 변환에 실패했습니다.'))
        return
      }
      pngBlob
        .arrayBuffer()
        .then((buf) => resolve(new Uint8Array(buf)))
        .catch(reject)
    }, 'image/png')
  })
}

/** Upscales, normalizes background polarity, and boosts contrast before Windows OCR. */
export async function preprocessImageForOcr(
  blob: Blob,
  preset: OcrPreprocessPreset = 'standard'
): Promise<Uint8Array> {
  const decoded = await decodeImageBlob(blob)
  try {
    const srcW = Math.max(1, decoded.width)
    const srcH = Math.max(1, decoded.height)

    let cropX = 0
    let cropY = 0
    let cropW = srcW
    let cropH = srcH
    let pad = STANDARD_PAD
    let scaleX: number
    let scaleY: number

    if (preset === 'miniErdaRight') {
      const fullProbeCanvas = document.createElement('canvas')
      fullProbeCanvas.width = srcW
      fullProbeCanvas.height = srcH
      const fullProbeCtx = fullProbeCanvas.getContext('2d', { willReadFrequently: true })
      if (fullProbeCtx) {
        fullProbeCtx.drawImage(decoded.source, 0, 0, srcW, srcH)
        const fullProbeData = fullProbeCtx.getImageData(0, 0, srcW, srcH).data
        const detected = findMiniErdaFragmentBounds(fullProbeData, srcW, srcH)
        if (detected) {
          return await renderMiniErdaFragmentCrop(decoded.source, srcW, srcH, detected)
        }
      }

      const roiX = srcW >= 160 && srcW >= srcH * 2.1 ? Math.floor(srcW * 0.5) : 0
      const roiW = Math.max(1, srcW - roiX)
      const roiY =
        srcH > srcW * 0.35 || (srcW >= 160 && srcH > srcW * 0.22) ? Math.floor(srcH * 0.62) : 0
      const roiH = Math.max(1, srcH - roiY)

      cropX = roiX
      cropY = roiY
      cropW = roiW
      cropH = roiH

      // Probe 1x ROI to tightly crop the right-pill white digits (`90`, `93`) with minimal pill border
      const probeCanvas = document.createElement('canvas')
      probeCanvas.width = roiW
      probeCanvas.height = roiH
      const probeCtx = probeCanvas.getContext('2d', { willReadFrequently: true })
      if (probeCtx) {
        probeCtx.drawImage(decoded.source, roiX, roiY, roiW, roiH, 0, 0, roiW, roiH)
        const probeData = probeCtx.getImageData(0, 0, roiW, roiH).data
        const bounds = findWhiteCoreBounds(probeData, roiW, roiH, 140)
        if (bounds && bounds.height <= 28) {
          return await renderMiniErdaFragmentCrop(decoded.source, srcW, srcH, {
            x: roiX + bounds.x,
            y: roiY + bounds.y,
            width: bounds.width,
            height: bounds.height
          })
        }
      }

      scaleX = 4
      scaleY = 5
      pad = MINI_ERDA_PAD
    } else if (preset === 'miniErda') {
      // Top icons only exist when full mini window was captured; skip crop on bottom-only strips
      if (srcH > srcW * 0.22) {
        cropY = Math.floor(srcH * 0.6)
        cropH = Math.max(1, srcH - cropY)
      }
      scaleX = 3
      scaleY = 4.5
      pad = MINI_ERDA_PAD
    } else {
      const baseScale =
        preset === 'auction'
          ? srcW < 1200
            ? 2.75
            : 2
          : srcH < 80 || srcW < 400
            ? 3
            : srcW < 1000
              ? 2.5
              : 2
      scaleX = baseScale
      scaleY = baseScale
    }

    const maxDrawEdge = MAX_CANVAS_EDGE - pad * 2
    const clampRatio = Math.min(
      1,
      maxDrawEdge / Math.max(1, cropW * scaleX),
      maxDrawEdge / Math.max(1, cropH * scaleY)
    )
    const drawW = Math.max(1, Math.round(cropW * scaleX * clampRatio))
    const drawH = Math.max(1, Math.round(cropH * scaleY * clampRatio))

    const canvas = document.createElement('canvas')
    canvas.width = drawW + pad * 2
    canvas.height = drawH + pad * 2

    const ctx = canvas.getContext('2d', { willReadFrequently: true })
    if (!ctx) {
      throw new Error('Canvas 2D 컨텍스트를 생성하지 못했습니다.')
    }

    ctx.fillStyle = '#ffffff'
    ctx.fillRect(0, 0, canvas.width, canvas.height)
    ctx.imageSmoothingEnabled = true
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(decoded.source, cropX, cropY, cropW, cropH, pad, pad, drawW, drawH)

    const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height)
    if (preset === 'auction') {
      if (maskAuctionIconBox(imgData.data, canvas.width, canvas.height, pad)) {
        ctx.putImageData(imgData, 0, 0)
      }
    } else if (preset === 'miniErda' || preset === 'miniErdaRight') {
      transformOcrPixels(imgData.data, canvas.width, canvas.height, pad, true, 'minChannel', 1.8)
      ctx.putImageData(imgData, 0, 0)
    } else {
      const dark = isDarkBackground(imgData.data, canvas.width, canvas.height, pad)
      transformOcrPixels(
        imgData.data,
        canvas.width,
        canvas.height,
        pad,
        dark,
        dark ? 'maxChannel' : 'luma',
        1.5
      )
      ctx.putImageData(imgData, 0, 0)
    }

    return await canvasToPngBytes(canvas)
  } finally {
    decoded.release()
  }
}
