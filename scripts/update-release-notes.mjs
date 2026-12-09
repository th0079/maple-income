// scripts/update-release-notes.mjs
import { readFileSync } from 'fs'

const tag = process.env.GITHUB_REF_NAME // v1.2.5
const token = process.env.GH_TOKEN

const version = tag.replace(/^v/, '') // 1.2.5

// 릴리스가 올라가는 저장소는 package.json#build.publish가 원천이다 (공개 릴리스 저장소 + 이 저장소)
const pkg = JSON.parse(readFileSync('package.json', 'utf-8'))
const repos = [pkg.build?.publish ?? []]
  .flat()
  .filter((target) => target.provider === 'github')
  .map((target) => `${target.owner}/${target.repo}`)

// CHANGELOG에서 해당 버전 섹션 추출
const changelog = readFileSync('CHANGELOG.md', 'utf-8')
const match = changelog.match(
  new RegExp(`## \\[${version}\\][^\\n]*\\n([\\s\\S]*?)(?=\\n## \\[|$)`)
)
const notes = match ? match[1].trim() : '업데이트 내역은 CHANGELOG.md를 참고하세요.'
const headers = { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }

let failed = repos.length === 0
if (failed) console.error('❌ 실패: package.json#build.publish에 GitHub 저장소가 없습니다.')

for (const repo of repos) {
  // 릴리스 ID 조회
  const tagRes = await fetch(`https://api.github.com/repos/${repo}/releases/tags/${tag}`, {
    headers
  })
  if (!tagRes.ok) {
    console.error(`❌ 릴리스를 찾지 못함 (${repo} ${tag}):`, await tagRes.text())
    failed = true
    continue
  }
  const { id } = await tagRes.json()

  // 릴리스 노트 업데이트
  const patchRes = await fetch(`https://api.github.com/repos/${repo}/releases/${id}`, {
    method: 'PATCH',
    headers,
    body: JSON.stringify({ body: notes })
  })

  if (patchRes.ok) {
    console.log(`✅ 릴리스 노트 업데이트 완료 (${repo} v${version})`)
  } else {
    console.error(`❌ 실패 (${repo}):`, await patchRes.text())
    failed = true
  }
}

if (failed) process.exit(1)
