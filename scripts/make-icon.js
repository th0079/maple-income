#!/usr/bin/env node
// 단풍잎 SVG → PNG/ICO 생성 스크립트
const fs = require('fs')
const path = require('path')

// 단풍잎 SVG (512x512)
const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512">
  <rect width="512" height="512" rx="80" fill="#1a1a2e"/>
  <!-- 단풍잎 -->
  <g transform="translate(256,256)">
    <!-- 메인 단풍잎 path -->
    <path d="
      M0,-120
      C10,-100 30,-90 20,-60
      C35,-70 50,-65 45,-45
      C60,-55 75,-48 65,-28
      C85,-35 95,-25 85,-5
      C100,-10 110,0 95,15
      C110,12 115,25 100,35
      C90,30 80,35 75,50
      C65,40 60,50 65,65
      C50,55 45,65 50,80
      C35,72 30,80 35,95
      L20,100 L0,95
      L-20,100 L-35,95
      C-30,80 -35,72 -50,80
      C-45,65 -50,55 -65,65
      C-60,50 -65,40 -75,50
      C-80,35 -90,30 -100,35
      C-115,25 -110,12 -95,15
      C-110,0 -100,-10 -85,-5
      C-95,-25 -85,-35 -65,-28
      C-75,-48 -60,-55 -45,-45
      C-50,-65 -35,-70 -20,-60
      C-30,-90 -10,-100 0,-120
      Z
    " fill="#e8472a" opacity="0.95"/>
    <!-- 줄기 -->
    <rect x="-5" y="85" width="10" height="40" rx="5" fill="#8B4513"/>
    <!-- 잎맥 중앙 -->
    <line x1="0" y1="-100" x2="0" y2="90" stroke="#c03020" stroke-width="2.5" opacity="0.5"/>
    <!-- 잎맥 좌우 -->
    <line x1="0" y1="20" x2="-70" y2="45" stroke="#c03020" stroke-width="1.5" opacity="0.4"/>
    <line x1="0" y1="20" x2="70" y2="45" stroke="#c03020" stroke-width="1.5" opacity="0.4"/>
    <line x1="0" y1="-20" x2="-60" y2="0" stroke="#c03020" stroke-width="1.5" opacity="0.4"/>
    <line x1="0" y1="-20" x2="60" y2="0" stroke="#c03020" stroke-width="1.5" opacity="0.4"/>
    <line x1="0" y1="-60" x2="-35" y2="-45" stroke="#c03020" stroke-width="1.5" opacity="0.4"/>
    <line x1="0" y1="-60" x2="35" y2="-45" stroke="#c03020" stroke-width="1.5" opacity="0.4"/>
  </g>
</svg>`

const svgPath = path.join(__dirname, '../build/icon.svg')
fs.writeFileSync(svgPath, svg)
console.log('SVG 생성 완료:', svgPath)

// sharp로 PNG/ICO 변환
let sharp
try {
  sharp = require('sharp')
} catch {
  console.error('sharp 모듈이 없습니다. 다음 명령으로 설치하세요:')
  console.error('  npm install --save-dev sharp')
  process.exit(1)
}

async function main() {
  const sizes = [16, 24, 32, 48, 64, 128, 256, 512]
  const pngBuffers = {}

  for (const size of sizes) {
    pngBuffers[size] = await sharp(Buffer.from(svg)).resize(size, size).png().toBuffer()
  }

  // 512x512 PNG → resources/icon.png
  const resourcesIconPath = path.join(__dirname, '../resources/icon.png')
  await sharp(Buffer.from(svg)).resize(512, 512).png().toFile(resourcesIconPath)
  console.log('resources/icon.png 생성 완료')

  // 256x256 PNG → build/icon.png
  const buildIconPath = path.join(__dirname, '../build/icon.png')
  await sharp(Buffer.from(svg)).resize(512, 512).png().toFile(buildIconPath)
  console.log('build/icon.png 생성 완료')

  // ICO 파일 생성 (16, 32, 48, 256 크기 포함)
  const icoSizes = [16, 32, 48, 256]
  const icoBufs = await Promise.all(
    icoSizes.map((s) => sharp(Buffer.from(svg)).resize(s, s).png().toBuffer())
  )
  const icoPath = path.join(__dirname, '../build/icon.ico')
  fs.writeFileSync(icoPath, createIco(icoBufs, icoSizes))
  console.log('build/icon.ico 생성 완료')

  console.log('\n✅ 아이콘 생성 완료! 다시 빌드하세요.')
}

// 간단한 ICO 파일 생성 (PNG 임베드 방식)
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

main().catch(console.error)
