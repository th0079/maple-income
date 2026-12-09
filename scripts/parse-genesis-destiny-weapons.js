const fs = require('fs')
const path = require('path')

const htmlPath = process.argv[2]
const outputDir = process.argv[3]

if (!htmlPath || !outputDir) {
  console.error('Usage: node scripts/parse-genesis-destiny-weapons.js <htmlPath> <outputDir>')
  process.exit(1)
}

const html = fs.readFileSync(htmlPath, 'utf8')
const htmlDir = path.dirname(htmlPath)
const tags = html.match(/<img\b[^>]*>/g) || []
const copied = new Set()

fs.mkdirSync(outputDir, { recursive: true })

for (const tag of tags) {
  const altMatch = tag.match(/alt=\"([^\"]+)\"/)
  const srcMatch = tag.match(/src=\"([^\"]+)\"/)

  if (!altMatch || !srcMatch) {
    continue
  }

  const rawAlt = altMatch[1].trim()
  const src = srcMatch[1]

  if (!src.includes('_files/')) {
    continue
  }

  if (!(rawAlt.startsWith('제네시스 ') || rawAlt.startsWith('데스티니 '))) {
    continue
  }

  const normalizedName = rawAlt.replace(/\(2차\)$/, '').trim()
  const relativeSrc = src.replace(/^\.\//, '')
  const sourcePath = path.resolve(htmlDir, relativeSrc)

  if (!fs.existsSync(sourcePath)) {
    continue
  }

  const extension = path.extname(sourcePath) || '.png'
  const targetPath = path.join(outputDir, `${normalizedName}${extension}`)

  fs.copyFileSync(sourcePath, targetPath)
  copied.add(path.basename(targetPath))
}

for (const fileName of Array.from(copied).sort((a, b) => a.localeCompare(b, 'ko'))) {
  console.log(fileName)
}
