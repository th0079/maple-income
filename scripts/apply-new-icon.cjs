const fs = require('fs')
const path = require('path')
const sharp = require('sharp')

// 사용법: node scripts/apply-new-icon.cjs <원본 이미지 경로>
const sourceImagePath = process.argv[2]
if (!sourceImagePath) {
  console.error('사용법: node scripts/apply-new-icon.cjs <원본 이미지 경로>')
  process.exit(1)
}

function createIco(pngBuffers, sizes) {
  const count = pngBuffers.length
  const headerSize = 6 + count * 16
  let offset = headerSize

  const offsets = pngBuffers.map((buf) => {
    const o = offset
    offset += buf.length
    return o
  })

  const header = Buffer.alloc(6)
  header.writeUInt16LE(0, 0) // reserved
  header.writeUInt16LE(1, 2) // ico type
  header.writeUInt16LE(count, 4)

  const dirEntries = pngBuffers.map((buf, i) => {
    const entry = Buffer.alloc(16)
    const s = sizes[i]
    entry.writeUInt8(s >= 256 ? 0 : s, 0) // width (0 = 256)
    entry.writeUInt8(s >= 256 ? 0 : s, 1) // height
    entry.writeUInt8(0, 2) // color count
    entry.writeUInt8(0, 3) // reserved
    entry.writeUInt16LE(1, 4) // planes
    entry.writeUInt16LE(32, 6) // bit count
    entry.writeUInt32LE(buf.length, 8)
    entry.writeUInt32LE(offsets[i], 12)
    return entry
  })

  return Buffer.concat([header, ...dirEntries, ...pngBuffers])
}

async function main() {
  if (!fs.existsSync(sourceImagePath)) {
    console.error('Source image not found:', sourceImagePath)
    process.exit(1)
  }

  // 1. Load source image and process with zero white halo / anti-aliased dark-gold border
  const { data, info } = await sharp(sourceImagePath)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true })
  const { width, height } = info

  const cx = 517
  const cy = 516.5
  const radius = 398
  const borderThickness = 2.5

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = (y * width + x) * 4
      const dx = x - cx
      const dy = y - cy
      const dist = Math.sqrt(dx * dx + dy * dy)

      if (dist > radius + borderThickness) {
        // Zero alpha and zero RGB to completely eliminate white halo
        data[idx] = 0
        data[idx + 1] = 0
        data[idx + 2] = 0
        data[idx + 3] = 0
      } else if (dist > radius) {
        // Outer dark gold border
        const alpha = Math.round(255 * (1 - (dist - radius) / borderThickness))
        data[idx] = 100
        data[idx + 1] = 78
        data[idx + 2] = 32
        data[idx + 3] = alpha
      } else if (dist > radius - 1.5) {
        // Blend edge into dark gold
        const f = (dist - (radius - 1.5)) / 1.5
        data[idx] = Math.round(data[idx] * (1 - f) + 100 * f)
        data[idx + 1] = Math.round(data[idx + 1] * (1 - f) + 78 * f)
        data[idx + 2] = Math.round(data[idx + 2] * (1 - f) + 32 * f)
      }
    }
  }

  const totalRadius = radius + borderThickness
  const diameter = Math.ceil(totalRadius * 2)
  const cropX = Math.round(cx - totalRadius)
  const cropY = Math.round(cy - totalRadius)

  const masterPngBuffer = await sharp(data, { raw: { width, height, channels: 4 } })
    .extract({ left: cropX, top: cropY, width: diameter, height: diameter })
    .resize(512, 512, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })
    .png()
    .toBuffer()

  // 2. Write to resources/icon.png
  const resourcesIconPath = path.join(__dirname, '../resources/icon.png')
  await sharp(masterPngBuffer).toFile(resourcesIconPath)
  console.log('✅ resources/icon.png 생성 완료')

  // 3. Write to build/icon.png
  const buildIconPath = path.join(__dirname, '../build/icon.png')
  await sharp(masterPngBuffer).toFile(buildIconPath)
  console.log('✅ build/icon.png 생성 완료')

  // 4. Write to renderer assets
  const appLogoPath = path.join(__dirname, '../src/renderer/src/assets/app-logo.png')
  const appIconPath = path.join(__dirname, '../src/renderer/src/assets/app-icon.png')
  await sharp(masterPngBuffer).toFile(appLogoPath)
  await sharp(masterPngBuffer).toFile(appIconPath)
  console.log('✅ src/renderer/src/assets/(app-logo.png, app-icon.png) 생성 완료')

  // 5. ICO 파일 생성 (16, 24, 32, 48, 64, 128, 256)
  const icoSizes = [16, 24, 32, 48, 64, 128, 256]
  const icoBufs = await Promise.all(
    icoSizes.map((s) => sharp(masterPngBuffer).resize(s, s).png().toBuffer())
  )
  const icoPath = path.join(__dirname, '../build/icon.ico')
  fs.writeFileSync(icoPath, createIco(icoBufs, icoSizes))
  console.log('✅ build/icon.ico 생성 완료')

  console.log('✨ 무결점 안티에일리어싱 앱 아이콘 변환 및 적용 완료!')
}

main().catch(console.error)
