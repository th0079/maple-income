const fs = require('fs')
const path = require('path')

const htmlPath = process.argv[2]
const outputDir = process.argv[3]

if (!htmlPath || !outputDir) {
  console.error('Usage: node scripts/parse-event-rings.js <htmlPath> <outputDir>')
  process.exit(1)
}

const html = fs.readFileSync(htmlPath, 'utf8')
const htmlDir = path.dirname(htmlPath)

const EVENT_RING_NAMES = new Set([
  '슈피겔만일루전링',
  '앱솔루트링',
  '오닉스링',
  '벤젼스링',
  '코스모스링',
  '쥬얼링',
  '결속링',
  '제로그라테스링',
  '어드벤처크리티컬링',
  '어드벤처다크크리티컬링',
  '딥다크링',
  '카오스링',
  '테네링',
  '글가',
  '글마',
  '글커',
  '글슈',
  '어웨이크링',
  '이터널링',
  '어비스 헌터스 링'
])

const tags = html.match(/<img\b[^>]*>/g) || []
const copied = new Set()

for (const tag of tags) {
  const altMatch = tag.match(/alt=\"([^\"]+)\"/)
  const srcMatch = tag.match(/src=\"([^\"]+)\"/)

  if (!altMatch || !srcMatch) {
    continue
  }

  const alt = altMatch[1].trim()
  const src = srcMatch[1]

  if (!EVENT_RING_NAMES.has(alt)) {
    continue
  }

  const relativeSrc = src.replace(/^\.\//, '')
  const sourcePath = path.resolve(htmlDir, relativeSrc)

  if (!fs.existsSync(sourcePath)) {
    continue
  }

  const extension = path.extname(sourcePath) || '.png'
  const targetPath = path.join(outputDir, `${alt}${extension}`)

  fs.copyFileSync(sourcePath, targetPath)
  copied.add(path.basename(targetPath))
}

const copiedList = Array.from(copied).sort((a, b) => a.localeCompare(b, 'ko'))

for (const fileName of copiedList) {
  console.log(fileName)
}
