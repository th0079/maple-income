const fs = require('fs')
const path = require('path')

const htmlPath = process.argv[2]
const outputDir = process.argv[3]

if (!htmlPath || !outputDir) {
  console.error('Usage: node scripts/parse-emblems.js <htmlPath> <outputDir>')
  process.exit(1)
}

const html = fs.readFileSync(htmlPath, 'utf8')
const htmlDir = path.dirname(htmlPath)

fs.mkdirSync(outputDir, { recursive: true })

const copied = new Set()
const excludedNameKeywords = ['기억', '페스티벌', '우등생', '에너지', '각성된', '넘쳐흐르는']
const rows = html.match(/<tr[\s\S]*?<\/tr>/g) || []

for (const row of rows) {
  const imageMatch = row.match(/<img class=\"V0NZnDRF\" src=\"([^\"]+)\"[^>]*alt=\"([^\"]+)\"/)
  if (!imageMatch) continue

  const [, src, alt] = imageMatch
  if (!src.includes('_files/') || !alt.includes('엠블렘')) continue

  const cellTexts = Array.from(
    row.matchAll(/<td[^>]*>[\s\S]*?<div[^>]*>([\s\S]*?)<\/div>[\s\S]*?<\/td>/g)
  ).map((match) =>
    match[1]
      .replace(/<br[^>]*>/gi, ' ')
      .replace(/<[^>]+>/g, '')
      .trim()
  )

  if (cellTexts.length < 3) continue

  const level = Number(cellTexts[1])
  const displayName = cellTexts[2]
  if (level !== 100 || !displayName) continue
  if (excludedNameKeywords.some((keyword) => displayName.includes(keyword))) continue

  const relativeSrc = src.replace(/^\.\//, '')
  const sourcePath = path.resolve(htmlDir, relativeSrc)
  if (!fs.existsSync(sourcePath)) continue

  const extension = path.extname(sourcePath) || '.png'
  const targetPath = path.join(outputDir, `${displayName}${extension}`)
  fs.copyFileSync(sourcePath, targetPath)
  copied.add(path.basename(targetPath))
}

for (const fileName of Array.from(copied).sort((a, b) => a.localeCompare(b, 'ko'))) {
  console.log(fileName)
}
