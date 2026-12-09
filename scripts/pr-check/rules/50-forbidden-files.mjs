// 비밀 값·로컬 데이터가 담길 수 있는 파일은 커밋하지 않는다
import path from 'node:path'
import { fail, pass } from '../lib.mjs'

const FORBIDDEN = [
  {
    test: (p) => /^\.env(\..+)?$/.test(path.basename(p)) && path.basename(p) !== '.env.example',
    why: '환경 변수 파일'
  },
  { test: (p) => /\.(pem|key|p12|pfx)$/i.test(p), why: '인증서·키 파일' },
  { test: (p) => /(^|\/)credentials[^/]*\.json$/i.test(p), why: '자격 증명 파일' },
  { test: (p) => /(^|\/)\.claude\/settings\.local\.json$/.test(p), why: '로컬 Claude 설정' },
  { test: (p) => /\.(sqlite3?|db)$/i.test(p), why: '데이터베이스 파일' }
]

export default {
  id: 'forbidden-files',
  title: '비밀·로컬 파일 없음',
  severity: 'error',
  check(ctx) {
    const problems = ctx.files
      .filter((f) => f.status !== 'D')
      .flatMap((f) =>
        FORBIDDEN.filter((rule) => rule.test(f.path)).map((rule) => `${f.path} (${rule.why})`)
      )
    if (problems.length === 0) return pass()
    return fail(`${problems.length}개 파일`, problems)
  }
}
