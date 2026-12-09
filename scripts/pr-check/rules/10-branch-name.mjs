// CLAUDE.md 3.1: 브랜치 이름은 <prefix>-<task_name> (소문자 케밥 케이스)
import { fail, pass } from '../lib.mjs'

const PREFIXES = ['feat', 'fix', 'refactor', 'docs']
const PATTERN = new RegExp(`^(${PREFIXES.join('|')})-[a-z0-9]+(-[a-z0-9]+)*$`)

export default {
  id: 'branch-name',
  title: '브랜치 이름',
  severity: 'error',
  check(ctx) {
    if (PATTERN.test(ctx.branch)) return pass(`\`${ctx.branch}\``)
    return fail(`\`${ctx.branch}\` → \`<${PREFIXES.join('|')}>-<작업-이름>\` 형식이어야 합니다`)
  }
}
