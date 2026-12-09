// CLAUDE.md 4.1: 일반 작업(PR)에서는 버전·릴리스 섹션을 바꾸지 않는다. 릴리스는 npm run release:cut이 한다.
import { fail, pass } from '../lib.mjs'

const text = (buffer) => buffer?.toString('utf8') ?? ''
const rootVersion = (buffer) => {
  try {
    return JSON.parse(text(buffer)).version
  } catch {
    return undefined
  }
}
const releaseHeadings = (buffer) =>
  new Set(
    [...text(buffer).matchAll(/^## \[([^\]]+)\]/gm)]
      .map((m) => m[1])
      .filter((name) => name.toLowerCase() !== 'unreleased')
  )

export default {
  id: 'version-unchanged',
  title: '버전·릴리스 섹션 변경 없음',
  severity: 'error',
  check(ctx) {
    const problems = []
    for (const file of ['package.json', 'package-lock.json']) {
      const [before, after] = [rootVersion(ctx.readBase(file)), rootVersion(ctx.readHead(file))]
      if (before !== after) problems.push(`${file} version: ${before} → ${after}`)
    }
    const baseHeadings = releaseHeadings(ctx.readBase('CHANGELOG.md'))
    const added = [...releaseHeadings(ctx.readHead('CHANGELOG.md'))].filter(
      (h) => !baseHeadings.has(h)
    )
    if (added.length)
      problems.push(`CHANGELOG.md에 새 버전 섹션: ${added.map((h) => `[${h}]`).join(', ')}`)

    if (problems.length === 0) return pass()
    return fail('버전은 릴리스 때 `npm run release:cut`으로 올립니다', problems)
  }
}
