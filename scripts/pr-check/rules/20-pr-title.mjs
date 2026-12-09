// CLAUDE.md 4.3: PR 제목은 Conventional Commits 형식 (squash 병합 시 커밋 메시지가 된다)
import { fail, pass } from '../lib.mjs'

const TYPES = [
  'feat',
  'fix',
  'refactor',
  'docs',
  'chore',
  'test',
  'perf',
  'style',
  'build',
  'ci',
  'revert'
]
const PATTERN = new RegExp(`^(${TYPES.join('|')})(\\([^)]+\\))?!?: \\S.*$`)
const VERSION_SUFFIX = /\(v\d+\.\d+\.\d+\)\s*$/

export default {
  id: 'pr-title',
  title: 'PR 제목 형식',
  severity: 'error',
  check(ctx) {
    const title = ctx.title.trim()
    if (!PATTERN.test(title)) {
      return fail(`\`<type>: <작업 요약>\` 형식이어야 합니다 (type: ${TYPES.join(', ')})`)
    }
    if (VERSION_SUFFIX.test(title)) {
      return fail('버전 표기 `(vX.Y.Z)`는 릴리스 커밋에만 씁니다')
    }
    return pass()
  }
}
