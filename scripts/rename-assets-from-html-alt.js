const fs = require('fs')
const path = require('path')

const htmlPath = process.argv[2]
const assetDir = process.argv[3]

if (!htmlPath || !assetDir) {
  console.error('Usage: node scripts/rename-assets-from-html-alt.js <html-path> <asset-dir>')
  process.exit(1)
}

const html = fs.readFileSync(htmlPath, 'utf8')

function toSafeFilename(value) {
  return value.replace(/[<>:"/\\|?*]/g, '').trim()
}

function shouldSkipName(name) {
  if (!name) return true

  const blocked = ['관련 문서 아이콘', '메이플스토리 로고 화이트', '상세 내용 아이콘', 'CC-white']

  if (blocked.includes(name)) return true
  if (name.endsWith('세트')) return true
  if (name.includes('주문서')) return true
  if (name.includes('영혼석')) return true
  if (name.includes('에너지 코어')) return true
  if (name.includes('특수형 에너지')) return true
  if (name.includes('온라인인쇄')) return true

  return false
}

const imageRegex =
  /<img[^>]+src="\.\/[^"]*_files\/([^"']+\.(?:png|webp|gif|svg))"[^>]+alt="([^"]+)"/g
const renameMap = new Map()

for (const match of html.matchAll(imageRegex)) {
  const sourceName = match[1]
  const itemName = match[2].trim()

  if (shouldSkipName(itemName)) continue
  if (renameMap.has(sourceName)) continue

  renameMap.set(sourceName, itemName)
}

let renamedCount = 0

for (const [sourceName, itemName] of renameMap.entries()) {
  const sourcePath = path.join(assetDir, sourceName)
  if (!fs.existsSync(sourcePath)) continue

  const ext = path.extname(sourceName)
  const destinationPath = path.join(assetDir, `${toSafeFilename(itemName)}${ext}`)
  if (sourcePath === destinationPath) continue
  if (fs.existsSync(destinationPath)) continue

  fs.renameSync(sourcePath, destinationPath)
  renamedCount += 1
  console.log(`${sourceName} -> ${path.basename(destinationPath)}`)
}

console.log(`RENAMED=${renamedCount}`)
