// CLAUDE.md 1: 모든 텍스트 파일은 BOM 없는 UTF-8
import path from 'node:path'
import { fail, pass, skip } from '../lib.mjs'

const TEXT_EXTENSIONS = new Set([
  '.ts',
  '.tsx',
  '.js',
  '.jsx',
  '.mjs',
  '.cjs',
  '.json',
  '.jsonc',
  '.md',
  '.css',
  '.html',
  '.yml',
  '.yaml',
  '.txt',
  '.sql',
  '.svg',
  '.toml'
])
const decoder = new TextDecoder('utf-8', { fatal: true })

export default {
  id: 'utf8-no-bom',
  title: 'BOM 없는 UTF-8',
  severity: 'error',
  check(ctx) {
    const targets = ctx.files.filter(
      (f) => f.status !== 'D' && TEXT_EXTENSIONS.has(path.extname(f.path).toLowerCase())
    )
    if (targets.length === 0) return skip('검사할 텍스트 파일 없음')

    const problems = []
    for (const { path: filePath } of targets) {
      const content = ctx.readHead(filePath)
      if (!content) continue
      if (content[0] === 0xef && content[1] === 0xbb && content[2] === 0xbf) {
        problems.push(`${filePath}: BOM 있음`)
        continue
      }
      try {
        decoder.decode(content)
      } catch {
        problems.push(`${filePath}: UTF-8이 아님`)
      }
    }
    if (problems.length === 0) return pass(`텍스트 파일 ${targets.length}개`)
    return fail(`${problems.length}개 파일`, problems)
  }
}
