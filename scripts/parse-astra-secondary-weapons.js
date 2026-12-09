const fs = require('fs')
const path = require('path')

const htmlPath = process.argv[2]
const outputDir = process.argv[3]

if (!htmlPath) {
  console.error('Usage: node scripts/parse-astra-secondary-weapons.js <html-path> [output-dir]')
  process.exit(1)
}

const html = fs.readFileSync(htmlPath, 'utf8')
const htmlDir = path.dirname(htmlPath)
const resourceDir = path.join(htmlDir, `${path.basename(htmlPath, '.html')}_files`)

function toSafeFilename(value) {
  return value.replace(/[<>:"/\\|?*]/g, '').trim()
}

const imageRegex = /<img[^>]+src="\.\/[^"]*_files\/([^"']+\.(?:png|webp|gif))"[^>]+alt="([^"]+)"/g
const seen = new Set()
const items = []

for (const match of html.matchAll(imageRegex)) {
  const file = match[1]
  const name = match[2].trim()

  if (!name.startsWith('아스트라 ')) continue
  if (name.includes('상자')) continue
  if (name === '아스트라 보조무기') continue
  if (seen.has(name)) continue

  seen.add(name)
  items.push({ name, file })
}

if (outputDir) {
  fs.mkdirSync(outputDir, { recursive: true })

  for (const item of items) {
    const source = path.join(resourceDir, item.file)
    if (!fs.existsSync(source)) continue

    const ext = path.extname(item.file)
    const destination = path.join(outputDir, `${toSafeFilename(item.name)}${ext}`)
    fs.copyFileSync(source, destination)
  }
}

for (const item of items) {
  console.log(`${item.name}\t${item.file}`)
}
console.log(`COUNT=${items.length}`)
