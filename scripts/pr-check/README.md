# PR 검사 봇

PR을 열거나 푸시하면 `.github/workflows/pr-check.yml`이 `scripts/pr-check/run.mjs`를 실행한다. `rules/` 폴더의 규칙을 파일 이름 순서로 돌리고, 결과 표를 PR 댓글 하나로 달아 둔다. 다시 검사하면 같은 댓글을 고친다.

- ❌ `error` 규칙이 하나라도 실패하면 검사가 실패한다(병합 전에 고친다).
- ⚠️ `warning` 규칙은 실패해도 검사는 통과한다(댓글에만 표시된다).
- ⏭️ 해당 사항이 없으면 건너뛴다.

## 로컬에서 돌리기

```bash
npm run pr:check                                   # origin/main 대비 커밋된 변경 전체 검사
npm run pr:check -- --skip-commands                # 타입 검사·린트·테스트를 빼고 빠른 규칙만
npm run pr:check -- --title "feat: 요약" --out report.md
npm run pr:check -- --base HEAD~3 --head HEAD      # 비교 범위 지정
```

PR 제목은 `--title`(없으면 마지막 커밋 제목), 브랜치는 `--branch`(없으면 현재 브랜치)를 쓴다.

## 규칙 추가하기

`rules/`에 `.mjs` 파일 하나를 만들면 규칙이 하나 늘어난다. 워크플로는 고치지 않아도 된다. 파일 이름 앞 숫자로 순서를 정하고, `_`로 시작하는 파일은 불러오지 않는다(잠깐 끌 때 사용).

### 1) 명령 규칙: 명령이 0으로 끝나면 통과

```js
// rules/84-markdown-lint.mjs
export default {
  id: 'markdown-lint',
  title: '마크다운 린트',
  severity: 'warning',
  command: 'npx markdownlint-cli2 "**/*.md"'
}
```

실패하면 출력 마지막 40줄이 댓글에 들어간다.

### 2) 코드 규칙: 바뀐 파일을 보고 판단

```js
// rules/70-no-console-log.mjs
import { fail, pass, skip } from '../lib.mjs'

export default {
  id: 'no-console-log',
  title: 'console.log 없음',
  severity: 'warning',
  check(ctx) {
    const targets = ctx.files.filter((f) => f.status !== 'D' && /^src\/.*\.tsx?$/.test(f.path))
    if (targets.length === 0) return skip('검사할 파일 없음')

    const hits = targets
      .filter((f) => ctx.readHead(f.path)?.toString('utf8').includes('console.log('))
      .map((f) => f.path)
    return hits.length ? fail(`${hits.length}개 파일`, hits) : pass()
  }
}
```

`check(ctx)`가 받는 값:

| 이름                    | 내용                                                                                              |
| :---------------------- | :------------------------------------------------------------------------------------------------ |
| `ctx.files`             | 바뀐 파일 `[{ status, path }]`. status는 `A`(추가)·`M`(수정)·`D`(삭제)·`R`(이름 바꿈, 새 경로) 등 |
| `ctx.readHead(path)`    | PR 쪽 파일 내용 `Buffer`, 없으면 `null`                                                           |
| `ctx.readBase(path)`    | main 쪽 파일 내용 `Buffer`, 없으면 `null`                                                         |
| `ctx.title`             | PR 제목                                                                                           |
| `ctx.branch`            | PR 브랜치 이름                                                                                    |
| `ctx.base` / `ctx.head` | 비교하는 두 커밋                                                                                  |

돌려주는 값은 `pass(메시지?)`, `fail(메시지, 세부 줄[]?)`, `skip(메시지)` 중 하나다(`../lib.mjs`). 아무것도 돌려주지 않으면 통과, 규칙 안에서 예외가 나면 그 규칙의 실패로 기록된다. `async check()`도 된다. 경로 접두사·정규식 묶음으로 고를 때는 `matchesAny(path, [...])`를 쓴다.

규칙을 추가하면 `prCheck.test.mjs`에 통과·실패 예시를 하나씩 넣는다(`npm run test:scripts`).

## 기본 규칙

| 파일                   | 수준 | 내용                                                                              |
| :--------------------- | :--: | :-------------------------------------------------------------------------------- |
| `10-branch-name`       |  ❌  | 브랜치 이름 `<feat\|fix\|refactor\|docs>-<작업-이름>`                             |
| `20-pr-title`          |  ❌  | PR 제목 `<type>: <요약>`, `(vX.Y.Z)` 금지                                         |
| `30-version-unchanged` |  ❌  | `package.json`·`package-lock.json` 버전, CHANGELOG 버전 섹션을 PR에서 바꾸지 않음 |
| `40-utf8-no-bom`       |  ❌  | 바뀐 텍스트 파일이 BOM 없는 UTF-8                                                 |
| `50-forbidden-files`   |  ❌  | `.env`·키·자격 증명·`.claude/settings.local.json`·DB 파일 커밋 금지               |
| `55-workflow-yaml`     |  ❌  | 바뀐 `.github/workflows/*.yml`·`*.yaml`의 YAML 문법 및 핵심 키(`on`·`jobs`·`runs-on`/`uses`·`steps`) |
| `80`~`83`              |  ❌  | 타입 검사·린트·단위 테스트·스크립트 테스트                                        |
