# 메이플스토리 패치 자동 감지 · 수정 · 배포 파이프라인 운영 가이드

## 1. 전체 흐름 (테스트월드 선행 → 본섭 차분 반영 → 승인 후 자동 배포)

1. **Stage 1 · 감지 (`scripts/game-update/detect.mjs`)**
   - GitHub Actions(`.github/workflows/game-update-watch.yml`)가 매일 KST 11:00 / 19:00 및 목요일 KST 15:00에 자동 실행됩니다.
   - **테스트월드(KMST)**(`https://maplestory.nexon.com/Testworld/News/Update`)와 **본섭(KMS)**(Nexon Open API `/maplestory/v1/notice-update`)을 모두 수집합니다.
   - **본섭 일반 공지**(`/maplestory/v1/notice`)는 제목에 `옥션`·`경매장`이 있는 공지만 받고, `generalNotice: true`인 도메인(`auction_fee`)으로만 거릅니다. 번호(15만대)를 `notice_id`에 넣고 `source`를 `live`로 골라 직접 실행할 수도 있습니다.
   - 10대 게임 도메인 매니페스트(`scripts/game-update/domain-manifest.json`)로 1차 필터링하고, 이미 처리된 공지·무시 목록(`GAME_UPDATE_IGNORED_IDS`)·동일 해시 PR은 건너뜁니다.
2. **Stage 2 · Agent 1: Analyzer (`anthropics/claude-code-action@v1`, 읽기 전용)**
   - 공지 발췌본과 현재 앱 코드를 대조하여 실제 수정이 필요한지 판정합니다.
   - 영향이 없으면(`impact_level: none`) 코드 수정 단계를 건너뛰고 무시 목록에 기록합니다.
   - 수정이 필요하면 표준 핸드오프 지시서(`updates/briefs/<server>-<id>-<YYYYMMDD>.md`)를 생성합니다.
3. **Stage 3 · Agent 2: Patcher (`anthropics/claude-code-action@v1`)**
   - 핸드오프 MD만 전달받아 코드·테스트·`CHANGELOG.md` (`## [Unreleased]`)를 수정하고 `typecheck` · `lint:app` · `test` · `test:scripts` · `pr:check` 통과 후 PR을 생성/갱신합니다.
   - **테스트월드 공지**: 반드시 **Draft PR** + `testworld-prep` 라벨로 생성합니다(자동 배포 차단).
   - **테스트월드 수정 공지 (`수정 클라이언트 ...`)**: 본문 해시 변경을 감지해 기존 Draft PR 브랜치에 **변경된 부분만 증분 반영**합니다.
   - **본섭 패치 공지**: 열려 있는 `testworld-prep` PR이 해당 패치와 일치하면 **기존 테섭 브랜치에서 본섭 대비 달라진 부분(Delta)만 수정**하고 `testworld-prep` 제거 → `live-verified` + `release:patch|minor` 부착 → Ready PR로 자동 승격합니다(신규 이미지 등 수동 작업 필요 시 Draft + `needs-manual-asset` 유지).
4. **Stage 4 · 안전 게이트 및 자동 배포 (`.github/workflows/auto-release.yml` → `release.yml`)**
   - 사용자가 PR을 리뷰하고 `main`에 **머지**하면 자동 실행됩니다.
   - `game-update` + `release:patch|minor|major` 라벨이 있고 `testworld-prep`·`needs-manual-asset`가 없을 때 `npm run release:cut` → `.github/workflows/release.yml`까지 자동으로 이어져 버전 업·태그·빌드·GitHub Release·Pages·릴리스 노트가 완료됩니다.
   - **배포를 보류하고 머지만 하고 싶을 때**: 머지 전 PR에서 `release:*` 라벨만 제거하면 자동 배포를 건너뜁니다.

---

## 2. GitHub 저장소 설정 (1회)

`Settings → Secrets and variables → Actions`에 아래 항목을 등록하세요.

| 구분 | 이름 | 필수 여부 | 설명 |
| :--- | :--- | :--- | :--- |
| Secret | `NEXON_API_KEY` | 필수 (본섭 감지) | Nexon Open API 키 |
| Secret | `CLAUDE_CODE_OAUTH_TOKEN` | 둘 중 하나 필수 | Claude Pro/Max 구독 토큰 (`claude setup-token`으로 발급) |
| Secret | `ANTHROPIC_API_KEY` | 둘 중 하나 필수 | Anthropic Console API 키 (구독 대신 API 과금 사용 시) |
| Secret | `GH_AUTOMATION_TOKEN` | 권장 (선택) | 본 저장소 `contents: write`, `pull-requests: write`, `variables: write` 권한 PAT. 설정 시 자동 생성 PR에서 `pr-check.yml`이 즉시 실행되고 `GAME_UPDATE_IGNORED_IDS` 자동 저장이 활성화됩니다. |

### Claude Pro 구독 토큰 발급 방법
```bash
claude setup-token
```
출력된 토큰 문자열을 `CLAUDE_CODE_OAUTH_TOKEN` Secret으로 등록하면 됩니다.

---

## 3. 로컬/수동 테스트 방법

```bash
# 1. 네트워크·API 키 없이 샘플 공지로 Stage 1 동작 확인
npm run game-update:detect -- --sample=testworld --dry-run
npm run game-update:detect -- --sample=live --dry-run

# 2. 실제 테스트월드 최신 공지 3건만 드라이런 스캔
npm run game-update:detect -- --source testworld --max 3 --dry-run

# 3. 자동화 스크립트 단위 테스트
npm run test:scripts
```

GitHub Actions 탭의 **Game Update Watch → Run workflow**에서도 `source`, `notice_id`, `force`, `dry_run`을 지정해 즉시 시운전할 수 있습니다.
