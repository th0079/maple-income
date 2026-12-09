#!/usr/bin/env node
/**
 * scripts/game-update/render-prompt.mjs
 *
 * 프롬프트 템플릿의 {{KEY}} 플레이스홀더를 치환해 출력 파일로 저장한다.
 * 사용법:
 *   node scripts/game-update/render-prompt.mjs --template <in.md> --out <out.md> --var KEY=VALUE ...
 */

import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'

function parseArgs(argv) {
  let templatePath = null
  let outPath = null
  const vars = {}

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i]
    if (arg === '--template') templatePath = argv[++i]
    else if (arg === '--out') outPath = argv[++i]
    else if (arg === '--var') {
      const pair = argv[++i] ?? ''
      const eq = pair.indexOf('=')
      if (eq === -1) throw new Error(`--var 형식 오류 (KEY=VALUE): ${pair}`)
      vars[pair.slice(0, eq)] = pair.slice(eq + 1)
    } else {
      throw new Error(`알 수 없는 옵션: ${arg}`)
    }
  }

  if (!templatePath || !outPath) {
    throw new Error('--template과 --out은 필수입니다.')
  }
  return { templatePath, outPath, vars }
}

const { templatePath, outPath, vars } = parseArgs(process.argv.slice(2))
let content = readFileSync(templatePath, 'utf8')

for (const [key, value] of Object.entries(vars)) {
  content = content.replaceAll(`{{${key}}}`, value)
}

mkdirSync(path.dirname(outPath), { recursive: true })
writeFileSync(outPath, content, 'utf8')
console.log(`✅ 프롬프트 렌더링 완료: ${outPath}`)
