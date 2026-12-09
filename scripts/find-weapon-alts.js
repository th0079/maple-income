const fs = require('fs')
const path = require('path')

const files = process.argv.slice(2)

for (const file of files) {
  if (!fs.existsSync(file)) {
    continue
  }

  const html = fs.readFileSync(file, 'utf8')
  const tags = html.match(/<img\b[^>]*>/g) || []
  const hits = new Set()

  for (const tag of tags) {
    const alt = tag.match(/alt=\"([^\"]+)\"/)
    const src = tag.match(/src=\"([^\"]+)\"/)

    if (!alt || !src || !src[1].includes('_files/')) {
      continue
    }

    if (alt[1].includes('제네시스') || alt[1].includes('데스티니')) {
      hits.add(`${alt[1]}\t${src[1]}`)
    }
  }

  if (hits.size > 0) {
    console.log(`FILE\t${path.basename(file)}`)
    for (const hit of hits) {
      console.log(hit)
    }
  }
}
