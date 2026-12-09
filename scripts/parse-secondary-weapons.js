const fs = require('fs')
const path = require('path')

const htmlPath = process.argv[2]

if (!htmlPath) {
  console.error('Usage: node scripts/parse-secondary-weapons.js <html-path>')
  process.exit(1)
}

const html = fs.readFileSync(htmlPath, 'utf8')
const htmlDir = path.dirname(htmlPath)
const resourceDir = path.join(htmlDir, `${path.basename(htmlPath, '.html')}_files`)
const outputDir = process.argv[3]

function decodeHtml(value) {
  return value
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&')
    .replace(/&#39;/g, "'")
}

function toSafeFilename(value) {
  return value.replace(/[<>:"/\\|?*]/g, '').trim()
}
const rowRegex = new RegExp(
  '<tr class="NVd-zTYb[^"]*"[\\s\\S]*?<img class="V0NZnDRF" src="[^"]*_files/([^"]+)"[\\s\\S]*?<td style="text-align:center;"[^>]*><div class="iR1C9VHd"[^>]*>(\\d+)</div></td><td style="text-align:center;"[^>]*><div class="iR1C9VHd"[^>]*>([^<]+)</div></td>',
  'g'
)

const rows = []
for (const match of html.matchAll(rowRegex)) {
  rows.push({
    file: match[1],
    level: Number(match[2]),
    name: decodeHtml(match[3].trim())
  })
}

const filtered = rows.filter((row) => {
  if (row.level !== 100) return false
  if (row.name.startsWith('이볼빙 ')) return false
  if (row.name.startsWith('블랙 ')) return true
  if (row.name.startsWith('래티나 ')) return false
  if (row.name.startsWith('메이플 ')) return false
  return true
})

const deduped = []
const seen = new Set()
for (const row of filtered) {
  if (seen.has(row.name)) continue
  seen.add(row.name)
  deduped.push(row)
}

if (outputDir) {
  fs.mkdirSync(outputDir, { recursive: true })
  for (const row of deduped) {
    const source = path.join(resourceDir, row.file)
    if (!fs.existsSync(source)) continue
    const ext = path.extname(row.file)
    const destination = path.join(outputDir, `${toSafeFilename(row.name)}${ext}`)
    fs.copyFileSync(source, destination)
  }
}

for (const row of deduped) {
  console.log(`${row.name}\t${row.file}`)
}
console.log(`COUNT=${deduped.length}`)
