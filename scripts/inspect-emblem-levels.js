const fs = require('fs')

const htmlPath = process.argv[2]

if (!htmlPath) {
  console.error('Usage: node scripts/inspect-emblem-levels.js <htmlPath>')
  process.exit(1)
}

const html = fs.readFileSync(htmlPath, 'utf8')
const pattern = /REQ LEV\s*100/gi
let match
let index = 0

while ((match = pattern.exec(html)) && index < 20) {
  const start = Math.max(0, match.index - 250)
  const end = Math.min(html.length, match.index + 250)
  const snippet = html.slice(start, end).replace(/\s+/g, ' ')
  console.log(`--- MATCH ${index + 1} ---`)
  console.log(snippet)
  index += 1
}
