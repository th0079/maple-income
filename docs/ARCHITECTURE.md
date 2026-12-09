# Maple Income 아키텍처 & 온보딩 가이드

> **기준 커밋**: `main` @ `4bd2a9f` (v2.30.0) · **작성일**: 2026-09-27 · **갱신**: 2026-09-28 기술 부채 해소 작업 반영([`.planning/TECH_DEBT_PLAN.md`](../.planning/TECH_DEBT_PLAN.md))
> **대상 독자**: 이 저장소에 새로 합류하는 개발자 (TypeScript · React · Electron 기본 지식 가정)
>
> 이 문서의 모든 서술은 소스 코드를 직접 읽고 확인한 내용이다. 동작 주장 중 일부는 재현 스크립트와 CI 로그로 검증했다([부록 D](#부록-d-검증-방법)).
> 라인 번호는 기준 커밋 기준이라 이후 변경으로 어긋날 수 있다. [부록 D](#부록-d-검증-방법)의 검증은 해소 작업 전 상태에 대한 것이며, 기존 `README.md`·`.planning/` 문서와 다른 부분은 [부록 C](#부록-c-기존-문서와의-차이-문서-드리프트)에 모았다.

## 목차

- [0. 한눈에 보기](#0-한눈에-보기)
- [1. 시스템 개요 및 기술 스택](#1-시스템-개요-및-기술-스택)
- [2. 디렉터리 구조 및 아키텍처 패턴](#2-디렉터리-구조-및-아키텍처-패턴)
- [3. 핵심 실행 라이프사이클 및 데이터 흐름](#3-핵심-실행-라이프사이클-및-데이터-흐름)
- [4. 핵심 모듈 및 도메인 로직](#4-핵심-모듈-및-도메인-로직)
- [5. 데이터 계층 및 외부 의존성](#5-데이터-계층-및-외부-의존성)
- [6. 특이 설계 패턴, 예외 처리, 기술 부채](#6-특이-설계-패턴-예외-처리-기술-부채)
- [7. 변경 작업 레시피](#7-변경-작업-레시피)
- [부록 A. IPC 채널 전체 목록](#부록-a-ipc-채널-전체-목록)
- [부록 B. 로컬 저장 위치](#부록-b-로컬-저장-위치)
- [부록 C. 기존 문서와의 차이 (문서 드리프트)](#부록-c-기존-문서와의-차이-문서-드리프트)
- [부록 D. 검증 방법](#부록-d-검증-방법)

---

## 0. 한눈에 보기

| 항목          | 사실                                                                                                                                                                                                                                | 근거                                                               |
| :------------ | :---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :----------------------------------------------------------------- |
| 제품 형태     | Windows 데스크톱 앱 (NSIS 설치 파일, GitHub Releases 자동 업데이트)                                                                                                                                                                 | `package.json` `build`, `.github/workflows/release.yml`            |
| 프로세스 구성 | Main 1개 + 창 3종: 메인 창, 사냥 위젯(같은 번들을 `?view=hunting-pip`로 로드), 변경내역 창(`data:` URL HTML)                                                                                                                        | `src/main/lib/mainWindow.ts`, `huntingPipWindow.ts`, `updater.ts`  |
| 소스 규모     | TS/TSX 134개 파일, 약 41,000줄 (Main 4.0k · Preload 0.5k · Shared 0.9k · Renderer 35.6k, 그중 컴포넌트 26.4k)                                                                                                                       | `git ls-files src`                                                 |
| 상태 관리     | Renderer의 Zustand 스토어 8개가 화면 상태의 기준, Main은 영속화·외부 호출·주간 초기화 담당                                                                                                                                          | `src/renderer/src/stores/`                                         |
| 영속화        | SQLite 파일 1개(`app-data.db`)를 **key-value 문서 저장소**로 사용. 11개 키에 JSON 전체를 통째로 덮어쓴다                                                                                                                            | `src/main/repository/sqliteRepository.ts`                          |
| 외부 연동     | Nexon Open API(Main에서만 호출), Supabase(Auth + 사용자당 스냅샷 1행), GitHub Releases(업데이트)                                                                                                                                    | `src/main/lib/nexonClient.ts`, `src/main/repository/syncEngine.ts` |
| 품질 게이트   | Vitest 단위 테스트(`npm test`) + `npm run typecheck && npm run lint:app`. 브랜치 푸시·PR마다 `ci.yml`이 세 가지를 모두 돌린다                                                                                                       | `package.json` scripts, `.github/workflows/ci.yml`                 |
| 가장 큰 위험  | 업데이트 피드는 토큰 없는 공개 릴리스 저장소로 옮겼지만, 이미 배포된 설치본(v2.31.0 이하)에는 비공개 저장소 읽기 토큰이 들어 있다. 옛 설치본이 새 버전으로 넘어온 뒤 그 토큰을 폐기해야 한다 ([6.4](#64-기술-부채-및-위험-현재) #3) | `package.json#build.publish`, `.github/workflows/release.yml`      |

---

## 1. 시스템 개요 및 기술 스택

### 1.1 해결하는 도메인 문제

메이플스토리 유저는 여러 캐릭터로 보스를 잡고, 보스가 떨구는 **강렬한 힘의 결정(이하 결정)** 을 상점에 팔아 메소를 번다. 결정 판매에는 게임 규칙상 한도가 있어 "이번 주에 실제로 얼마를 벌 수 있는가"를 손으로 계산하기 어렵다. 이 앱은 다음을 한곳에서 계산·기록한다.

1. **보스 결정 수익**: 캐릭터별 보스 클리어 체크 → 판매 한도를 반영한 이번 주 실현/예상 수익 → 매주 목요일 자동 결산.
2. **부가 수익/지출**: 보스 드롭 아이템(파티 분배), 메소 가계부, 재물 획득의 비약 사냥 기록(메소 + 솔 에르다 조각 환산).
3. **캐릭터 정보 조회**: Nexon Open API로 장비·스펙·유니온·HEXA/V 매트릭스·성장 히스토리·강화(스타포스/잠재/큐브) 기록 조회.
4. **데이터 이동**: 로컬 우선 저장 + 선택적 클라우드 스냅샷(다른 기기에서 이어하기) + 백업 파일.

### 1.2 코드를 읽기 전에 알아야 할 도메인 규칙

| 용어 / 규칙        | 코드상 정의                                                                                                                                    | 위치                                                      |
| :----------------- | :--------------------------------------------------------------------------------------------------------------------------------------------- | :-------------------------------------------------------- |
| 보스 키            | `` `${name}__${difficulty}` `` (예: `검은 마법사__하드`)                                                                                       | `bossKey()` in `src/shared/bossRegistry.ts`               |
| 보스 데이터        | 일간 24 · 주간 54 · 월간 2 · 시즌 4 템플릿(카이·메이린 노멀/하드, 1인 전용). 시즌 보스 가격은 0이며 사용자가 보스별로 설정(수익 계산에는 `buildBossMap(설정 가격)`으로 만든 맵을 넘긴다) | `src/shared/data/boss_data.json`                          |
| 결정 1개 수익      | `Math.floor(price / max(1, partySize))` (파티원 수로 나눈 1인 몫, 내림)                                                                        | `calcCrystalIncome()` in `src/shared/incomeCalculator.ts` |
| 캐릭터 한도        | 주간 보스 결정은 캐릭터당 **비싼 순 상위 12개**만 판매                                                                                         | `CHARACTER_CRYSTAL_LIMIT = 12`                            |
| 계정 한도          | 주간(캐릭터별 상위 12) + 월간 + 일간 결정을 한 풀에 모아 **비싼 순 상위 90개**만 판매                                                          | `ACCOUNT_CRYSTAL_LIMIT = 90`                              |
| 시즌 보스          | 두 한도 모두에서 제외하고 전액 합산                                                                                                            | `calcAccountIncome()`                                     |
| 주간 초기화        | 매주 **목요일 00:00 KST**. 주차 식별자 `weekKey` = 그 목요일의 KST 날짜(`YYYY-MM-DD`)                                                          | `getKstWeeklyStart()` in `src/shared/kstTime.ts`          |
| 일간 / 월간 초기화 | 매일 00:00 KST / 매월 1일 00:00 KST                                                                                                            | `src/renderer/src/utils/resetTracker.ts`                  |
| 월간 보스 잠금     | 이번 달에 이미 잡았지만 **이번 주 수익에는 넣지 않는** 상태(`locked`). 이번 달 지난 주 처치는 시각으로, 수동 잠금은 `manualLockMonth`로 판정   | `getEntryClearState()` in `utils/resetTracker.ts`         |
| ocid / ouid        | ocid = Nexon 캐릭터 식별자(캐릭터 동일성 판정 기준), ouid = 계정 식별자(강화 기록 조회에 사용)                                                 | `isSameCharacter()` in `characterStore.ts`                |
| 소재 / 재획        | 소형 재물 획득의 비약 1개 = 30분 사냥. 사냥 기록은 "1소재(30분)" 단위로 환산 표시                                                              | `src/renderer/src/components/PotionSession/`              |

### 1.3 기술 스택

| 구분            | 기술 (package.json 버전)                                   | 역할                                                                                                                          |
| :-------------- | :--------------------------------------------------------- | :---------------------------------------------------------------------------------------------------------------------------- |
| 언어            | TypeScript `^6.0.3`, TSX                                   | 전 계층. `tsconfig.node.json`(main/preload/shared) · `tsconfig.web.json`(renderer/shared) 두 프로젝트로 분리                  |
| 런타임          | Electron `^41.6.1` (CI는 Node 22)                          | Main(Node) + Renderer(Chromium)                                                                                               |
| 빌드            | electron-vite `^5.0.0`, Vite `^7.3.3`                      | main/preload/renderer 3개 번들. Main/Preload는 `dependencies`를 번들하지 않고 런타임 `require`로 남김                         |
| 패키징/배포     | electron-builder `^26`, electron-updater `^6.3.9`          | NSIS 설치 파일 생성, GitHub Releases 업로드와 자동 업데이트                                                                   |
| UI              | React `^19.2.6`, Tailwind CSS `^4.3` (`@tailwindcss/vite`) | 함수 컴포넌트 + 유틸리티 클래스. 테마는 `html[data-theme]` + 다크일 때 `html.dark` 클래스(`@custom-variant dark`)             |
| 상태 관리       | Zustand `^5.0.13`                                          | 도메인별 스토어 8개 (`stores/`)                                                                                               |
| 차트/아이콘/DnD | recharts `^3.8`, lucide-react, `@dnd-kit/*`                | 수익·히스토리 차트, 아이콘, 캐릭터 순서 드래그                                                                                |
| 로컬 DB         | better-sqlite3 `^12.10` (네이티브 모듈)                    | `app-data.db`, `enhance-history-cache.db`. 동기 API                                                                           |
| 레거시 저장소   | electron-store `^11`                                       | SQLite 도입 이전 저장소. 현재는 마이그레이션 원본 겸, SQLite 저장 파일이 없는 첫 실행에서 SQLite를 열지 못할 때의 대체 저장소 |
| 클라우드        | `@supabase/supabase-js` `^2.112`                           | 이메일/비밀번호 인증 + `user_snapshots` 테이블 (Main 프로세스에서만 사용)                                                     |
| 로깅            | electron-log `^5.4`                                        | `main/lib/logger.ts`로 Main 전체와 Renderer console을 `userData/logs/main.log`에 기록                                         |
| 테스트          | Vitest `^5`                                                | `src/**/*.test.ts` 순수 로직·스토어 단위 테스트. `TZ=UTC` 고정, 스토어는 `src/renderer/src/test/fakeWindow.ts`                |
| ID              | uuid `^14`                                                 | 모든 엔티티 id                                                                                                                |
| 개발 도구       | ESLint 9(flat config) + Prettier 3, markdownlint           | `eslint.config.mjs`, `.prettierrc.yaml`                                                                                       |

> **의존성 배치 규칙**: electron-vite 5는 `build.externalizeDeps` 기본값이 `true`라 Main/Preload에서 쓰는 라이브러리(`better-sqlite3`, `electron-store`, `@supabase/supabase-js`, `electron-updater` 등)는 반드시 `dependencies`에 있어야 설치 파일의 `node_modules`에 포함된다. Renderer 라이브러리는 Vite가 번들하므로 `devDependencies`에 둔다(`react`, `zustand`, `recharts`, `@dnd-kit/*`, `tailwindcss` 등). 그래야 설치 파일의 `node_modules`에 다시 들어가지 않는다.

### 1.4 개발 환경 빠른 시작

```bash
npm install          # postinstall에서 electron-builder install-app-deps로 better-sqlite3를 Electron ABI로 재빌드
npm run dev          # scripts/run-electron-vite.cjs → electron-vite dev (ELECTRON_RUN_AS_NODE 제거 후 실행)
npm test             # Vitest 단위 테스트
npm run typecheck && npm run lint:app   # 타입·린트 검사
npm run gsd          # 위 검사 + 테스트 + src 변경 시 CHANGELOG.md 수정 여부 확인 (scripts/gsd-check.cjs)
```

개발 모드(`!app.isPackaged`)는 운영 데이터와 격리된다.

- `userData`를 `<userData>/dev`로 옮기고(`src/main/index.ts`), DB 파일명에 `.dev`를 붙인다(`app-data.dev.db`, `enhance-history-cache.dev.db`, `supabase-auth.dev.json`).
- 개발 DB가 없으면 상위 폴더의 운영 DB(`app-data.db`)를 읽기 전용으로 열어 `VACUUM INTO`로 한 번 복제해 시작한다(WAL의 최근 변경 포함, `resolveDatabasePath()`).
- `.env`에 `VITE_SUPABASE_DEV_URL`/`VITE_SUPABASE_DEV_ANON_KEY`가 없으면 개발 모드의 클라우드 저장/불러오기는 Main(`SyncEngine`)과 Renderer(`isCloudSyncBlocked()`) 양쪽에서 차단된다.
- `.env`, `token.txt`는 비밀값 파일이다. 읽거나 문서·로그에 옮기지 않는다.

---

## 2. 디렉터리 구조 및 아키텍처 패턴

### 2.1 적용된 아키텍처 패턴

| 패턴                                   | 이 코드베이스에서의 모습                                                                                                                                                       |
| :------------------------------------- | :----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **프로세스 격리 계층형**               | Renderer → Preload(`contextBridge`) → Main. Renderer의 CSP가 `default-src 'self'`라 외부 네트워크 호출은 구조적으로 Main에서만 가능하다(`src/renderer/index.html`)             |
| **Repository + Facade**                | `AppRepository` 인터페이스 → `SqliteRepository` / `ElectronStoreRepository` 구현, `src/main/store.ts`가 지연 해석(lazy resolve) 파사드                                         |
| **선언형 IPC 레지스트리**              | `{ channel, handler }` 배열을 루프로 `ipcMain.handle` 등록 (`storeHandlers.ts`, `apiHandlers.ts`)                                                                              |
| **스마트 클라이언트(두꺼운 Renderer)** | 도메인 규칙과 상태 전이의 대부분이 Renderer 스토어·유틸에 있고, Main은 저장·외부 호출·주간 초기화만 한다. 영속화는 "Renderer가 계산한 전체 배열을 Main이 그대로 저장"하는 방식 |
| **시간 기반 상태 판정**                | 클리어 여부를 플래그가 아니라 `clearedAt` 타임스탬프와 "현재 주기"의 비교로 매번 계산한다(`getBossClearState()`). 초기화가 늦거나 중복돼도 표시값이 스스로 맞춰지는 이유       |
| **Local-first + 수동 스냅샷 동기화**   | 평소에는 로컬 SQLite만 사용. 클라우드는 사용자가 누를 때만 전체 데이터를 gzip 스냅샷 1행으로 업로드/다운로드(`SyncEngine`). 실시간 동기화는 의도적으로 제거됨                  |
| **파생 스토어(Derived store)**         | `incomeStore`는 자체 원천 데이터 없이 `useCharacterStore.subscribe`로 캐릭터 변경마다 수익을 다시 계산한다                                                                     |

### 2.2 시스템 구성도

```mermaid
flowchart LR
  subgraph R["Renderer 프로세스 - Chromium, CSP self"]
    direction TB
    UI["React 페이지 11개 + 모달<br/>components/*"]
    ST["Zustand 스토어 8개<br/>stores/*"]
    UT["순수 계산 유틸<br/>utils/*, registries/*"]
    BR["services/bridge.ts"]
    UI --> ST
    UI --> UT
    ST --> UT
    ST --> BR
  end
  subgraph P["Preload - contextBridge"]
    PL["preload/index.ts<br/>storeApi · nexonApi · authApi · syncApi · backupApi<br/>updaterApi · appApi · pipApi · devApi · api(통합)"]
  end
  subgraph M["Main 프로세스 - Node.js"]
    direction TB
    IPC["ipc/*Handlers.ts"]
    FAC["store.ts 파사드"]
    REPO["repository/*<br/>SqliteRepository · ElectronStoreRepository"]
    LIB["lib/*<br/>nexonClient · enhanceHistoryService<br/>skillIconCache · updater · weeklyReset"]
    SCH["resetScheduler.ts<br/>30초마다 주간 경계 감시"]
    SYN["syncEngine.ts · supabaseClient.ts"]
    IPC --> FAC
    IPC --> LIB
    IPC --> SYN
    FAC --> REPO
    SCH --> LIB
    SCH --> FAC
    SYN --> FAC
  end
  SH["src/shared<br/>types · bossRegistry · incomeCalculator"]
  BR -- "ipcRenderer.invoke" --> PL
  PL -- "IPC 채널" --> IPC
  M -- "webContents.send 이벤트" --> R
  REPO --> DB[("userData/app-data.db")]
  LIB --> NX[("Nexon Open API")]
  SYN --> SB[("Supabase")]
  LIB --> GH[("GitHub Releases")]
  SH -.-> R
  SH -.-> M
```

### 2.3 디렉터리별 단일 책임

```text
src/
├── main/                    Electron Main: 앱 생명주기, IPC, 영속화, 외부 네트워크, 주간 초기화
│   ├── index.ts             조립(composition root). 오류 로그 → 핸들러 등록 → 시작 보정 → 스케줄러 → 메인 창
│   ├── store.ts             AppRepository 지연 해석 파사드 (모든 Main 코드의 저장소 진입점, 부분 갱신 patch*)
│   ├── resetScheduler.ts    KST 주간 경계 감시, 놓친 주차 결산, 가상 시간 IPC(dev:get/set-virtual-now)
│   ├── ipc/                 채널 등록 (store: / api: / auth: sync: / backup:), handleTrusted(요청 출처 확인),
│   │                        validators(저장 인자 검사), storeNotifications(창 간 store:changed)
│   ├── lib/                 도메인 서비스: Nexon 클라이언트·오류 분류, 강화 기록 캐시, 스킬 아이콘 캐시,
│   │                        주간 결산(weeklyReset), 시작 보정·자동 백업, 가상 시간, 로거, 업데이터, 창
│   ├── repository/          AppRepository 계약과 구현, 전환(resolver), 스냅샷 직렬화, 클라우드 동기화
│   └── services/            Supabase 클라이언트와 세션 파일 저장 어댑터
├── preload/                 contextBridge로 노출하는 API 객체(index.ts)와 window 타입(index.d.ts)
├── shared/                  Main·Renderer 공용: 도메인/DTO 타입, 보스 템플릿과 data/boss_data.json(가격 원천),
│                            crystalIncome(수익 규칙), kstTime(KST 시각), bossLock(월간 잠금), storeChanges(채널 변경 키)
└── renderer/
    ├── index.html           CSP 정의, React 진입
    └── src/
        ├── main.tsx         ?view=hunting-pip 이면 HuntingPip, 아니면 App 렌더
        ├── App.tsx          부트스트랩, 페이지 전환(useState 라우팅), 전역 이벤트 구독, 전역 모달
        ├── stores/          도메인 상태 + 영속화 오케스트레이션 (Zustand), noticeStore(화면 알림), storeGuards
        ├── utils/           순수 계산: 결정 최적화, KST 리셋 판정, 수익 페이지/대시보드/달력 집계, 공유 이미지
        ├── services/        bridge.ts(IPC 진입점), characterSpecService.ts(스펙 API 병렬 조회)
        ├── registries/      보스·드롭 조회 API (utils의 데이터 위에 얇은 조회 계층)
        ├── hooks/           useMonthNavigation, useDragScroll, useElementWidth(요소 폭 측정), useBossMap(시즌 가격 반영 보스 맵)
        ├── test/            fakeWindow.ts (스토어 단위 테스트용 가짜 preload 브리지)
        ├── components/      페이지별 폴더(대형) + Common/ 공용 UI
        └── assets/          보스·드롭·큐브 이미지, item-catalog.json(지연 로드)
supabase/schema.sql          클라우드 스키마 (user_snapshots 1개 테이블 + RLS)
scripts/                     실행 래퍼, 릴리스 노트 반영, GSD 게이트, 에셋 파싱·아이콘 생성 스크립트
.planning/                   GSD 기획 산출물 (PROJECT.md, codebase/*.md)
```

Renderer 페이지(`App.tsx`의 `Page` 유니온)와 담당 컴포넌트는 다음과 같다.

| 페이지 키           | 컴포넌트                                                              | 주 데이터 원천                                        |
| :------------------ | :-------------------------------------------------------------------- | :---------------------------------------------------- |
| `dashboard`         | `Dashboard/index.tsx` (1,930줄), `BossChecklist/`, `BossConfigModal/` | characterStore, incomeStore, dropStore, settingsStore |
| `income`            | `IncomePage/index.tsx` (2,785줄)                                      | `buildIncomePageSummary()` (`utils/incomePage.ts`)    |
| `drop-settings`     | `DropItemSettings/index.tsx` (2,259줄), `DropManagementPanel.tsx`     | dropStore                                             |
| `ledger`            | `Ledger/index.tsx`, `Cylinder3DDonutChart.tsx`                        | ledgerStore                                           |
| `potion-session`    | `PotionSession/index.tsx`                                             | potionSessionStore, ledgerStore                       |
| `calendar`          | `ActivityCalendar/`                                                   | `buildCalendarActivity()` (`utils/calendarData.ts`)   |
| `equipment`         | `CharacterEquipment/`                                                 | Nexon `character/item-equipment` (스토어 없이 직접)   |
| `spec`              | `CharacterSpec/`                                                      | `fetchCharacterSpecData()` (`services/`)              |
| `character-history` | `CharacterHistory/`                                                   | Nexon 날짜 조회 + `characterProgressHistory`          |
| `enhance-history`   | `EnhanceHistory/` (hooks · lib · components 분리)                     | `api:get-enhance-history-day`                         |
| `settings`          | `Settings/index.tsx` (1,687줄)                                        | 설정, 클라우드, 백업, 테스트 옵션, DB 검색, 업데이트  |

### 2.4 계층 경계 규칙

| 규칙                                                                                                 | 강제 수단                                                                                                              |
| :--------------------------------------------------------------------------------------------------- | :--------------------------------------------------------------------------------------------------------------------- |
| Renderer는 Node/Electron 모듈, SQLite, 외부 URL에 직접 접근하지 않는다                               | `contextIsolation` + `sandbox: true` + CSP `default-src 'self'`, Main 핸들러는 `handleTrusted()`로 요청 출처 확인      |
| Renderer의 IPC 호출은 `services/bridge.ts`의 `storeApi`·`nexonApi` 등을 쓴다                         | 컴포넌트에는 `window.api` 직접 호출이 없다 (preload가 `window.electron`도 노출하지 않음)                               |
| `src/shared`는 양쪽 번들에 들어가므로 Electron/DOM 의존이 없어야 한다                                | 두 tsconfig가 모두 `src/shared/**` 포함. Shared는 Renderer 폴더를 import하지 않는다                                    |
| 영속 구조를 바꾸면 types → repository(2종) → ipc → preload(2파일) → store → 부트스트랩을 함께 바꾼다 | `AGENTS.md` 규칙, 저장 채널의 변경 키·인자 검사 누락은 `storeHandlers.test.ts`가 잡는다 ([7.1](#71-새-영속-필드-추가)) |

---

## 3. 핵심 실행 라이프사이클 및 데이터 흐름

### 3.1 Main 프로세스 부트스트랩

진입점은 `package.json`의 `"main": "./out/main/index.js"` → 소스 `src/main/index.ts`다.

```mermaid
sequenceDiagram
  autonumber
  participant E as Electron
  participant I as main/index.ts
  participant U as lib/updater.ts
  participant H as ipc 핸들러들
  participant S as resetScheduler.ts
  participant F as store.ts
  participant W as lib/mainWindow.ts
  E->>I: 모듈 평가
  I->>U: configureAutoUpdater() - autoDownload=false, before-quit 조용한 설치
  I->>I: 개발 모드면 userData를 userData/dev 로 변경
  I->>E: requestSingleInstanceLock() - 실패 시 즉시 종료
  E-->>I: app.whenReady()
  I->>H: registerStore / Api / Auth / Backup / HuntingPip Handlers
  I->>F: runStartupMigrations() - 첫 저장소 호출 → resolveAppRepository()
  F-->>I: SqliteRepository, 읽기 전용 대체, 또는 첫 실행 폴백
  I->>I: 과거 결산 수동 잠금 보정·잠금 형식 변환 (고칠 때만 자동 백업 후 저장)
  I->>S: initResetScheduler() 호출(await 안 함)
  S->>S: 저장된 가상 시각 불러오기 → checkMissedResets() - 꺼져 있던 동안 지난 주차 결산(동기 실행)
  I->>W: createMainWindow() - 960x800, preload 주입
  S->>S: 마이크로태스크에서 남은 주차 처리 후 setInterval(tickCheck, 30초)
  W-->>U: ready-to-show → setupAutoUpdater + checkForUpdates (패키지 빌드만)
```

알아둘 점:

- better-sqlite3가 동기 API라 `checkMissedResets()`는 Renderer 페이지가 로드되기 전에 끝난다. 이때 보내는 `weekly-reset-applied` 이벤트는 받는 쪽이 없지만, 결산은 `pendingWeeklyResetRecord`에 남아 있어 화면이 불러올 때 팝업으로 보여 준다([6.3](#63-비직관적인-설계-결정) #4).
- 저장소를 읽기 전용으로 열었다면 창이 뜬 뒤 대화상자로 알린다(`showRepositoryWarning()`).
- 메인 창 `close` 이벤트는 항상 `preventDefault()` 후 Renderer에 `app:request-exit`를 보낸다. 실제 종료는 Renderer가 `app:confirm-exit(true)`를 호출해야 일어난다(`createMainWindow()`).
- 메인 창이 닫히면 `closeHuntingPip()`로 위젯도 닫아 앱이 종료되게 한다.

### 3.2 Renderer 부트스트랩

```mermaid
flowchart TD
  A["main.tsx"] --> B{"URL 쿼리 view=hunting-pip ?"}
  B -- "예" --> PIP["HuntingPip만 렌더<br/>인증·동기화·리셋 초기화 없음"]
  B -- "아니오" --> APP["App.tsx init()"]
  APP --> C["authStore.initAuth()<br/>세션 복원만, 클라우드 자동 Pull 없음"]
  C --> VT["syncVirtualNowFromMain()<br/>가상 시각을 Main에 맞춤"]
  VT --> D["restoreSnapshotIfNeeded()<br/>예전 버전이 남긴 가상 시간 백업만 되돌림"]
  D --> E["sanitizePersistedDataIfNeeded()<br/>미래 시각 데이터 정리 후 필요 시 일괄 저장"]
  E --> F["스토어 6개 load() 병렬<br/>settings, characters, drops, presets, ledger, potion"]
  F --> G["incomeStore.recalculate()"]
  G --> H["스플래시 해제<br/>최소 0.8초, 안전 타임아웃 4초<br/>늦으면 불러오는 중 배너"]
  APP -.-> T["절전·잠금 해제, 창 포커스 때 loadCharacters()<br/>DB 재조회 + applyResets()"]
  APP -.-> EV["이벤트 구독<br/>weekly-reset-applied, store:changed, app:resumed, app:request-exit, update:*"]
```

- `characterStore.load()`는 DB에서 읽은 뒤 `applyResets()`(일간·월간 초기화)와 `scheduleResetCheck()`(다음 자정/목요일 타이머), `migrateGuildNames()`(길드명 누락 보정)를 이어서 실행한다.
- 두 창 모두 최상위 `AppErrorBoundary` 안에서 그린다(`main.tsx`). 처리하지 않은 Promise 거부는 로그와 화면 알림으로 남는다.
- 라우팅 라이브러리는 없다. `useState<Page>`로 페이지를 바꾸며, 이동 시 이전 페이지 컴포넌트는 언마운트된다. 페이지를 오가도 유지해야 하는 상태는 스토어에 둔다.

### 3.3 E2E 흐름 ① 보스 클리어 체크 → 수익 재계산 → 저장

가장 자주 일어나는 흐름이자, 데이터 흐름의 기본형이다.

```mermaid
sequenceDiagram
  autonumber
  actor User as 사용자
  participant UI as BossChecklist · Dashboard
  participant CS as characterStore
  participant IS as incomeStore
  participant CO as utils/crystalOptimizer
  participant PL as preload storeApi
  participant H as ipc/storeHandlers
  participant DB as SqliteRepository
  User->>UI: 보스 아이콘 클릭
  UI->>CS: toggleClear(characterId, bossKey)
  CS->>CS: toggleBossClearState() - clearedAt 기록 또는 해제
  CS-->>IS: subscribe 콜백
  IS->>CO: calcAccountIncome(characters, 시즌 가격 반영 맵)
  CO-->>IS: AccountIncome - 12개와 90개 한도 적용 결과
  IS-->>UI: 수익 카드 리렌더
  CS->>CS: persist() - 직렬 큐, 대기 중 요청은 하나로 병합
  CS->>PL: setCharacters(캐릭터 전체 배열, baseWeeklyReset)
  PL->>H: invoke store:set-characters
  H->>H: 인자 모양 검사, 주간 초기화 이후의 오래된 저장이면 거부
  H->>DB: setCharacters() - app_state 행 UPSERT
  H-->>PL: 완료 후 다른 창에 store:changed 전송
  CS->>CS: authStore.markDataChanged()
```

설계 포인트:

1. **낙관적 갱신**: 화면은 `set()` 직후 바뀌고, 저장은 뒤따른다. 저장이 실패하면 알림을 띄우고 화면 상태는 유지해 다음 저장 때 다시 시도한다. 주간 초기화 이후라 거부되면 다시 불러온다.
2. **쓰기 직렬화**: `persist()`는 모듈 변수 `persistQueuePromise`와 `hasPendingPersist`로 쓰기를 한 줄로 세우고, 대기 중 요청을 하나로 합친다. 빠른 연속 클릭에서 저장 순서가 뒤바뀌지 않게 하려는 장치다(`characterStore.ts:522`).
3. **전체 배열 덮어쓰기**: 보스 하나를 바꿔도 캐릭터 전체 배열 JSON을 다시 쓴다. 데이터가 작아 성능 문제는 없다. 작성자가 여럿일 때의 완충 장치는 [6.2](#62-트랜잭션원자성-전략).

### 3.4 E2E 흐름 ② 주간 초기화 (목요일 00:00 KST)

```mermaid
sequenceDiagram
  autonumber
  participant T as setInterval 30초
  participant S as resetScheduler.ts
  participant W as lib/weeklyReset.ts
  participant F as store.ts
  participant DB as SQLite
  participant APP as Renderer App.tsx
  participant DS as dropStore
  T->>S: tickCheck()
  S->>S: 이번 주 시작이 lastCheckedWeekStart보다 뒤인가
  S->>F: readWeeklySnapshotState() - 캐릭터, 드롭, 가계부, 히스토리
  S->>S: buildBossMap(settings.seasonBossPrices) - 시즌 가격 반영 맵
  S->>W: buildWeeklySnapshot(weekKey, ...)
  W-->>S: record, remainingDropRecords, resetCharacters, nextResetTimestamps
  S->>F: persistWeeklySnapshot()
  F->>DB: 트랜잭션 - incomeHistory(개수 제한 없음), pending, dropRecords, characters, resetTimestamps<br/>빈 주차는 결산 없이 초기화만
  S-->>APP: 처리가 끝나면 한 번 weekly-reset-applied(가장 최근 결산 또는 null)
  APP->>APP: loadCharacters() + loadDrops() + recalculate()
  APP->>DS: 결산이 있으면 setResetScoreboard(record) - 주간 결산 팝업
```

`buildWeeklySnapshot()`(`src/main/lib/weeklyReset.ts:339`)이 하는 일:

- 보스 수익: `collectWeekClears()`로 해당 `weekKey`의 처치를 모으고 `summarizeCrystalIncome()`으로 12개/90개 한도를 적용한다(`shared/crystalIncome.ts`, 실시간 수익과 같은 함수). 월간·시즌·주간은 `[pendingWeeklySnapshotClearedAt, clearedAt]`(같은 시각은 한 번), 일간은 `weeklyDailyClearedDates`와 예전 형식 `clearedAt`으로 판단하고, 수동 잠금은 뺀다.
- `calculateDropIncome()`: 이번 주 `dropRecords`를 아이템×캐릭터×파티 인원×보관함 구분(`storage`) 단위로 합쳐 `record.dropItems`로 옮기고, 나머지 주차 기록만 `remainingDropRecords`로 남긴다. 보관함 획득 기록(`storage: 'acquired'`)은 수익 0으로 남기고, 보관함 판매 기록(`storage: 'sold'`)은 그 주 수익이다. 보관함(`dropStorage`) 자체는 결산과 무관하게 판매·사용할 때까지 남는다.
- `calculateLedgerNet()`: 주간 범위의 가계부 수입−지출.
- `resetWeeklyBossStates()`: 주간·시즌 보스를 `pending`으로 되돌리고, 월간·일간 보스는 스냅샷 보조 필드만 비운다. 수동 모드 백업(`manualBossBackup`)도 같은 규칙으로 초기화한다.

여러 주 동안 앱을 켜지 않았다면 `processWeeklyBoundaryCrossings()`가 지나간 주마다 초기화를 적용하되, 기록이 하나도 없는 빈 주차는 결산을 남기지 않는다(`isEmptyWeeklyRecord()`). 창에는 끝난 뒤 한 번만 알린다.

### 3.5 E2E 흐름 ③ 캐릭터 추가 (Nexon API)

1. `AddCharacterModal` → `nexonApi.lookupCharacter(name)` → IPC `api:lookup-character`.
2. Main `lookupCharacter()`(`nexonClient.ts`): `requireApiKey()`로 설정의 API 키를 읽고 `GET /id?character_name=` → `ocid` → `GET /character/basic?ocid=` → `{ ocid, ...basic }` 반환.
3. 모달이 `Character` 필드(이름·월드·직업·레벨·아바타·길드)를 만들어 `characterStore.addCharacter()` 호출.
4. `isSameCharacter()`: 양쪽에 ocid가 있으면 ocid로, 예전 기록(ocid 없음)은 이름으로 같은 캐릭터인지 본다. 같으면 새로 만들지 않고 기존 id를 유지한 채 정보만 덮어쓴다(`status: 'merged'`). 그래서 닉네임이 바뀌어도 보스·드롭·가계부 기록이 이어진다.

### 3.6 E2E 흐름 ④ 강화 기록 조회 (일 단위 캐시)

```mermaid
sequenceDiagram
  autonumber
  participant PG as EnhanceHistory 페이지
  participant HK as useEnhanceHistoryRange
  participant SV as enhanceHistoryService.ts
  participant C as enhance-history-cache.db
  participant NX as nexonClient.ts
  participant API as Nexon history API
  PG->>HK: type, ouid, 기간
  loop 워커 4개가 최신 날짜부터 하나씩 처리
    HK->>SV: api:get-enhance-history-day(type, ouid, date)
    alt 확정된 날짜(하루 종료 후 1시간 경과)이고 캐시 있음
      SV->>C: readCache()
      C-->>SV: items
    else 오늘 등 미확정 날짜 또는 캐시 없음
      SV->>NX: getEnhanceHistory() - next_cursor 끝까지, Main 동시 요청 4개 제한
      NX->>API: GET x-nxopen-api-key 헤더
      API-->>NX: 페이지 목록과 next_cursor
      SV->>C: 확정 날짜면 writeCache()
    end
    SV-->>HK: date, items, fromCache
    HK->>PG: 150ms 단위로 묶어 setState
  end
```

- 조회 가능 범위는 API 제약을 반영한다: 공통 최근 2년(`ENHANCE_HISTORY_RETENTION_YEARS`), 타입별 시작일(`ENHANCE_HISTORY_FIRST_DATE`, `src/shared/types.ts`).
- Renderer는 연속 5일 실패하면 API 키 오류 등으로 보고 중단한다(`MAX_CONSECUTIVE_FAILURES`). 같은 날짜 동시 요청은 Main의 `inFlight` 맵이 하나로 합친다.

### 3.7 E2E 흐름 ⑤ 클라우드 저장·불러오기와 백업 파일

```mermaid
sequenceDiagram
  autonumber
  participant UI as Settings · MigrationConfirmModal
  participant A as authStore
  participant E as SyncEngine
  participant SD as snapshotData.ts
  participant SB as Supabase user_snapshots
  UI->>A: syncNow() 클라우드에 저장
  A->>E: sync:upload-local
  E->>E: 가상 시간이거나 dev 전용 클라우드가 없으면 건너뜀
  E->>E: 로컬 캐릭터 0개인데 클라우드에 데이터가 있으면 skipped
  E->>SD: buildSnapshotFile(savedAt, forCloud) - apiKey와 userAvatar 비움
  E->>SB: upsert user_id, payload(JSON → gzip → base64), saved_at
  E-->>A: success, syncedAt
  A->>A: localStorage msi.cloudLastSavedAt.사용자id 기록
  UI->>A: pullCloudDataToLocal() 클라우드에서 불러오기
  A->>E: sync:pull-cloud
  E->>SB: select payload, saved_at
  E->>SD: parseSnapshotFile() 검증 → applySnapshotData()
  SD->>SD: 수동 잠금 수익 보정·잠금 형식 변환 후 replaceAppState(11개 키, 트랜잭션 1개)
  SD-->>A: 모든 창에 store:changed(store:replace-app-state)
  A->>A: reloadAllStores() - 모든 스토어 다시 load
```

- 업로드는 요청 1회 `upsert`라 중간 실패 시 이전 스냅샷이 그대로 남는다.
- 백업 파일(`backup:export`/`backup:import`)은 같은 `BackupFile` 형식(`app: 'maplestory-income'`, `formatVersion: 2` — 월간 잠금을 `manualLockMonth`로 저장하면서 올렸고, 구버전 앱은 더 새 형식을 거부한다)을 쓰되 프로필 이미지를 포함하고 API 키는 뺀다. 가져오기는 BOM 제거 → JSON 파싱 → `parseSnapshotFile()` → `applySnapshotData()` 순서다.
- `applySnapshotData()`는 현재 기기의 `apiKey`를 항상 유지하고, 스냅샷의 `userAvatar`가 비어 있으면 기기 값을 유지한다.

### 3.8 E2E 흐름 ⑥ 사냥 위젯 ↔ 메인 창 동기화

사냥 위젯은 같은 Renderer 번들을 `?view=hunting-pip`로 연 **별도 창(별도 JS 힙)** 이다. 두 창은 Zustand 스토어를 공유하지 않으므로 Main의 브로드캐스트로 맞춘다.

```mermaid
sequenceDiagram
  participant PIP as 사냥 위젯 창
  participant M as Main storeHandlers
  participant APP as 메인 창 App.tsx
  PIP->>PIP: 등록 직전 settings, ledger, potion 스토어를 다시 load()
  PIP->>M: store:set-potion-session-state - 사냥 기록 + 연동 가계부 (트랜잭션 1개)
  M-->>APP: store:changed 이벤트 - 채널명 전달
  APP->>APP: 채널의 변경 키(potionSessionEntries, ledgerEntries)로 두 스토어 load() + markDataChanged()
```

- 변경 키 표(`shared/storeChanges.ts`)에 있는 저장 채널(`store:set-*`, `store:patch-*`)은 저장 후 **요청을 보낸 창을 제외한** 모든 창에 `store:changed`를 보낸다(`registerStoreHandlers()`, 거부된 저장은 알리지 않음). 수신 측은 채널의 변경 키로 다시 불러올 스토어를 고른다.
- 위젯의 스톱워치는 `localStorage`(`huntingPip.stopwatch`)에 시작 시각을 저장해 창을 닫았다 열어도 이어진다(`useStopwatch.ts`).

### 3.9 종료 흐름

`mainWindow.on('close')` → `app:request-exit` → `App.tsx`가 로그인 상태면 `ExitConfirmModal`(취소/종료, 이번 실행에서 바뀐 내용이 클라우드에 없으면 안내와 [클라우드에 저장하고 종료]), 아니면 즉시 `app:confirm-exit(true)` → Main이 `isForceQuitting = true`로 창을 닫는다. 업데이트가 내려받아진 상태라면 `before-quit`에서 `autoUpdater.quitAndInstall(true, false)`로 설치 마법사 없이 설치한다(`updater.ts`).

---

## 4. 핵심 모듈 및 도메인 로직

시스템의 중추는 아래 5개 모듈이다.

| #   | 모듈                             | 핵심 파일                                                                                                |
| :-- | :------------------------------- | :------------------------------------------------------------------------------------------------------- |
| 4.1 | 보스 상태 모델 & 리셋 엔진       | `stores/characterStore.ts`, `utils/resetTracker.ts`, `main/resetScheduler.ts`, `main/lib/weeklyReset.ts` |
| 4.2 | 결정 수익 최적화                 | `shared/crystalIncome.ts`, `utils/crystalOptimizer.ts`, `shared/incomeCalculator.ts`                     |
| 4.3 | 드롭 & 주간 결산 원장            | `stores/dropStore.ts`, `utils/incomePage.ts`, `utils/dropAnalytics.ts`                                   |
| 4.4 | 영속성 계층                      | `main/store.ts`, `main/repository/*`                                                                     |
| 4.5 | IPC 브리지 & 외부 API 게이트웨이 | `preload/index.ts`, `main/ipc/*`, `main/lib/nexonClient.ts`, `enhanceHistoryService.ts`                  |

### 4.1 보스 상태 모델 & 리셋 엔진

**데이터 구조** (`src/shared/types.ts`):

```ts
interface CharacterBossEntry {
  bossKey: string // `${name}__${difficulty}`
  partySize: number // 1~6 (보스별 상한은 BOSS_MAX_PARTY)
  isCleared: boolean // 판정 결과를 저장해 두는 값 (clearState와 함께 normalizeBossEntry가 채움)
  clearedAt: string | null // 처치 ISO 시각 (예전 버전은 월간 잠금에 '#locked'를 붙였다)
  pendingWeeklySnapshotClearedAt?: string | null // 월간 초기화로 지워지는 클리어를 주간 결산까지 보존
  clearState: 'pending' | 'cleared' | 'locked'
  weeklyDailyClearedDates?: string[] // 일간 보스: 이번 주에 잡은 KST 날짜들
  manualLockMonth?: string | null // 월간 수동 잠금(수익 제외)을 건 달, KST 'YYYY-MM'
}
```

**상태 판정 규칙**: 저장된 `clearState`보다 `getEntryClearState(entry, resetType, now)`(`utils/resetTracker.ts`)의 계산 결과가 진실이다. 월간 보스는 `manualLockMonth`가 이번 달이면 `locked`이고, 그 밖에는 `getBossClearState(isCleared, clearedAt, resetType, now)`가 처치 시각으로 판정한다.

- 일간·주간·시즌: `clearedAt`이 현재 주기(일/주) 안이면 `cleared`, 아니면 `pending`.
- 월간: 수동 잠금이 이번 달이면 `locked`. 그 밖에는 이번 달 밖이면 `pending`, 이번 달이면서 이번 주면 `cleared`, 이번 달이지만 이전 주면 `locked`.

```mermaid
stateDiagram-v2
  [*] --> pending
  pending --> cleared: toggleClear 또는 스케줄러 complete_flag
  cleared --> pending: toggleClear 해제
  cleared --> pending: 주기 경과로 clearedAt이 현재 주기 밖
  pending --> locked: toggleBossLock - 월간만
  cleared --> locked: 월간 보스를 이번 달 이전 주에 잡음
  locked --> pending: toggleBossLock 해제
  locked --> pending: 다음 달 1일 KST
```

**초기화 책임 분담** (가장 헷갈리는 부분):

| 초기화 | 담당                                                                                                                                                                                                                                                                                                                                           | 트리거                                                                                                                |
| :----- | :--------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :-------------------------------------------------------------------------------------------------------------------- |
| 주간   | **Main** `resetScheduler` → `buildWeeklySnapshot()` → `persistWeeklySnapshot()`                                                                                                                                                                                                                                                                | 30초 폴링(`tickCheck`), 앱 시작(`checkMissedResets`), 가상 시간 변경(`dev:set-virtual-now`)                           |
| 일간   | **Renderer** `characterStore.applyResets()` → `resetBossEntry()`                                                                                                                                                                                                                                                                               | `load()` 시, 절전·잠금 해제와 창 포커스 때 App의 `loadCharacters()`, 다음 KST 자정 `setTimeout`(`scheduleResetCheck`) |
| 월간   | **Renderer** 같은 경로. 수동 잠금은 그 달 동안만 유지하고, 당월 처치는 시각을 그대로 보존한다(잠금 여부는 시각으로 판정). 새 달이면 `toPendingPreservingClearHistory()`로 처치 시각을 `pendingWeeklySnapshotClearedAt`에 옮겨 주간 결산에서 누락되지 않게 하고, 달이 주 중간에 바뀐 뒤 다시 잡아도 지난 달 마지막 처치를 그 주 결산까지 남긴다 | 같음                                                                                                                  |

Renderer에는 `RENDERER_APPLIES_WEEKLY_RESET = false`(`characterStore.ts:115`) 스위치가 있어 주간 초기화 코드 경로가 남아 있지만 꺼져 있다. 초기화 시각 기록(`ResetTimestamps`)도 `lastWeeklyReset`은 Main이, `lastDailyReset`·`lastMonthlyReset`은 Renderer가 `store:patch-reset-timestamps`로 바뀐 필드만 쓴다.

**수동/자동 추적 모드**: `Character.bossMode`가 `'auto'`면 `syncCharacterScheduler()`가 Nexon 스케줄러 API(`/scheduler/character-state`)의 `boss_contents`를 `mapSchedulerBossesToEntries()`(`utils/schedulerBossMapper.ts`)로 보스 목록과 클리어 상태로 바꾼다(주간 초기화 후 미접속으로 인해 등록 플래그가 비활성화된 경우, 또는 캐시샵 입장 전이라 `boss_contents`에 `cycle: 'bossMonthly'` 항목만 오는 경우에도 기존 주간·일간 보스 구성을 보존하고 주간/시즌 보스의 클리어 상태만 pending으로 안전하게 리셋. 후자는 월간 보스만 API 기준으로 반영). 수동 → 자동 전환 때 현재 목록을 `manualBossBackup`(주차 키 포함)에 저장하고, 자동 → 수동 때 `restoreManualBosses()`로 복구한다(같은 주면 그대로, 주가 바뀌었으면 주간 보스만 `pending`으로). 같은 보스는 백업보다 지금 남아 있는 이번 주기 처치 기록(주간·시즌은 이번 주, 월간은 이번 달 처치·잠금, 일간은 이번 주 날짜)을 이어받아 자동 모드에서 쌓인 처치가 주간 결산에서 빠지지 않게 한다. 스케줄러는 월간 보스의 처치 여부만 주고 처치 시각은 주지 않으므로, 월간 기록이 사라지면 다시 자동으로 바꿀 때 지난주 처치가 이번 주 처치로 잡히기도 한다. `mapSchedulerBossesToEntries()`는 자동 모드 동기화에서 앱에 남은 이번 주기 처치 기록을 지우지 않는다 — 앞선 동기화에서 API가 확인한 기록이고 한 주기 안에서 인게임 처치는 취소되지 않으므로, API가 미처치를 줘도·인게임 스케줄러 등록에서 빠져도 유지해 주중 등록 해제로 이번 주 수익이 사라지지 않는다. 반대로 수동 → 자동 전환(`existingIsManual`)에서는 실제로 잡았다면 API에 이미 반영돼 있다고 보고, API가 처치로 확인한 수동 처치만 인정한다(월간 수동 잠금은 수익 제외 설정이라 유지, 일간은 오늘 날짜만 확인하고 지난 날짜 기록은 유지). 스케줄러를 불러오지 못하면(OCID 없음·데이터 없음·조회 오류) 수동 처치를 확인할 수 없으므로 자동으로 바꾸지 않고 오류를 돌려준다(확인 없이 지우면 실제 월간 처치가 다음 동기화 때 이번 주 처치로 다시 잡힌다). 확인되지 않아 되돌린 수동 처치는 백업에 남아 수동으로 돌아가면 복원된다.

### 4.2 결정 수익 최적화

`summarizeCrystalIncome(collectWeekClears(characters, bossMap, weekKey))`(`shared/crystalIncome.ts`) 알고리즘. 실시간 수익(`calcAccountIncome()`), 주간 결산, 수익 현황의 이번 주, 대시보드 목표 달성률이 모두 이 함수를 쓴다:

1. 캐릭터마다 이번 주 클리어한 주간 보스 결정을 비싼 순으로 정렬해 상위 12개만 후보에 넣는다.
2. 월간 보스는 이번 주에 속한 서로 다른 클리어 시각 수만큼, 일간 보스는 이번 주 서로 다른 클리어 날짜 수만큼 후보에 넣는다.
3. 전체 후보를 비싼 순으로 정렬해 상위 90개를 합산한다.
4. 시즌 보스 수익은 한도와 무관하게 더한다.

예상 수익(`calcExpectedAccountIncomeBreakdown()`)은 클리어와 무관하게 선택한 보스 전체로 같은 계산을 하되, 일간 보스는 주 7회, 월간 보스는 "이번 주 클리어 수 + 아직 안 잡았으면 1회"로 본다.

> 규칙을 바꿀 때는 `shared/crystalIncome.ts` 하나만 고친다. 예상 수익은 규칙이 달라(클리어 여부 무관) `crystalOptimizer.ts`에 두되 90개 선택은 `applyAccountCrystalLimit()`을 같이 쓴다.

**시즌 보스 가격**: 시즌 보스(`메이린`·`카이`, 각 노멀/하드, 1인 전용, 캐릭터당 1종 선택) 가격은 보스별 설정값(`seasonBossPrices.byBoss`, 예전 단일 `{ normal, hard }` 형식은 `메이린`으로 호환)이다. 공용 `BOSS_MAP`(템플릿은 얼려 있음)의 시즌 보스 가격은 0이고, 가격이 필요한 계산에는 `buildBossMap(설정 가격)`으로 만든 새 맵을 넘긴다. Main 결산은 설정을 읽어 직접 만들고, Renderer는 `getPricedBossMap()`(가격별 메모이즈)과 `useBossMap()` 훅으로 수익 계산·보스 레지스트리·달력·대시보드·수익 현황·결산 화면에 전달한다. 가격을 바꾸면 `incomeStore`가 다시 계산한다.

### 4.3 드롭 & 주간 결산 원장

드롭 수익은 **주차에 따라 저장 위치가 다른 2단 구조**다.

```mermaid
flowchart LR
  A["addRecord()<br/>이번 주 대상"] --> R[("dropRecords<br/>weekKey = 이번 주")]
  B["addRecord · updateWeekEntry · removeWeekEntry<br/>지난 주차 대상"] --> H[("incomeHistory[weekKey].dropItems")]
  R -- "주간 초기화 calculateDropIncome()" --> H
  R --> L["이번 주 표시<br/>getDropRecordTotal()"]
  H --> P["지난 주차 표시<br/>buildIncomePageSummary()"]
```

- **가격 고정**: 기록 시점의 시세를 `snapshotPrice`로 저장한다. 이후 시세를 바꿔도 과거 수익은 변하지 않는다. `dropStore.load()`는 `snapshotPrice`가 없는 옛 기록에 현재 시세를 한 번 채워 넣는다.
- **과거 주차의 원본은 히스토리**: 지난 주차 수정은 `dropRecords`가 아니라 `incomeHistory[].dropItems`와 `dropIncome`을 직접 고친다.
- **`load()` = 매번 실행되는 마이그레이션 파이프라인**: 레거시 `dropItemDetails` → `dropItems` 변환, 이름으로 캐릭터 id 재매핑, 삭제된 아이템·캐릭터 기록 제거, 주차별 합계 재계산, 오래된 결산 팝업 레코드 정리를 모두 수행하고 바뀐 것이 있으면 저장한다.
- **드롭 보관함**: `dropStorage`(DropStorageItem[])는 판매·사용 전 아이템이다. `addToStorage()`는 수익 0 획득 기록(`storage: 'acquired'`)과 보관함 아이템을 함께 만들고, `sellFromStorage()`는 보관함 등록 기록을 판매 기록(`storage: 'sold'`, 판매 전 아이템을 `storageItem`에 보관)으로 바꾼 뒤 보관함에서 지우며(이번 주 등록 기록은 그 자리에서 `sold`로. 지난 주 등록이면 그 주 기록을 `soldLater`(수익 0, `storageLinkedAt` = 판매일)로 바꾸고 — 결산한 주면 `moveSettledStorageGroup`으로 결산 묶음에서 하나를 나눔 — 이번 주에 `pastSale` 판매 기록(`storageLinkedAt` = 획득일, 획득 개수에서 뺌)을 만든다. 판매 수익은 판매한 주. 구분별 수익 제외·판매 여부·개수 규칙은 `shared/dropStorage.ts`), `updateStorageSale()`은 결산 전 판매 기록을 그 자리에서 고치고, `cancelStorageSale()`은 판매를 취소해 아이템을 보관함에 넣는다(`sold`는 그 기록을, `pastSale`은 판매 기록을 지우고 획득한 주의 `soldLater`를 `acquired`로 되돌림). `consumeFromStorage()`는 보관함에서만 지운다. 모두 `store:set-drop-state`(선택 인자 `dropStorage`) 트랜잭션 하나로 저장한다. 결산 전 기록을 지울 때는 이번에 지운 기록만 보고(결산으로 빠진 기록은 지운 것이 아님) 획득 기록이면 보관함 아이템도 지운다(`syncStorageWithRemovedRecords`, 판매 기록은 그 자체가 드롭이라 지우면 되돌리지 않는다). 결산·결산 정규화·수정 묶음 키에 `storage`를 넣고, 수익 0인 결산 항목을 지우는 정규화에서 보관함 획득은 남긴다(`hasDropContent`). 수익 계산(`dashboard`·`dropAnalytics`·수익 현황·결산)은 획득 기록을 명시적으로 0으로 본다.
- **히스토리는 불변이 아니다**: 드롭 아이템이나 캐릭터를 삭제하면 과거 주차 레코드의 해당 드롭도 지워지고 `dropIncome`이 다시 계산된다(`removeItem()`, `removeCharacterEntries()`, `load()`).

**수익 현황 페이지의 "과거 주차 격리" 원칙**: `buildIncomePageSummary()`(`utils/incomePage.ts:192`)는 현재 주차만 실시간 캐릭터 상태로 계산하고, 지난 주차는 `incomeHistory` 스냅샷만 사용한다. 체크리스트를 조작해도 지난 주 수익이 바뀌지 않게 하려는 규칙이다.

**가계부 ↔ 사냥 기록 연동**: `potionSessionStore.addEntry()`는 가계부 `사냥` 수입 항목을 만들어 그 id를 `ledgerEntryId`로 연결하고, 사냥 기록과 가계부를 `store:set-potion-session-state` 트랜잭션 하나로 저장한 뒤 두 스토어 상태를 바꾼다. 삭제도 같은 방식이다. 반대로 `ledgerStore.updateEntry()`·`removeEntry()`는 연결된 항목의 수정·삭제를 거부해 양쪽 정합성을 지킨다.

### 4.4 영속성 계층

```mermaid
flowchart TD
  S["store.ts getRepository() 첫 호출"] --> A["createSqliteRepository()<br/>app-data.db 열기, WAL, 11개 키 기본값 시드"]
  A -- "예외" --> F{"SQLite 저장 파일이 있나?"}
  F -- "예" --> RO["읽기 전용 저장소 + 대화상자 안내"]
  F -- "아니오(첫 실행)" --> ES["ElectronStoreRepository로 폴백<br/>app-data.json"]
  A --> B{"app_meta.migration_source 있음?"}
  B -- "예" --> OK["SqliteRepository 사용"]
  B -- "아니오" --> C{"SQLite에 의미 있는 데이터?"}
  C -- "예" --> M1["sqlite-existing 표시"] --> OK
  C -- "아니오" --> D{"electron-store에 의미 있는 데이터?"}
  D -- "예" --> M2["replaceAppState()로 전체 복사<br/>electron-store 표시"] --> OK
  D -- "아니오" --> M3["empty 표시"] --> OK
```

- **물리 스키마**: `app_state(key TEXT PRIMARY KEY, value TEXT, updated_at TEXT)` + `app_meta(key, value, updated_at)`. 12개 키(`characters`, `settings`, `resetTimestamps`, `dropItems`, `dropRecords`, `incomeHistory`, `pendingWeeklyResetRecord`, `bossPresets`, `ledgerEntries`, `characterProgressHistory`, `potionSessionEntries`, `dropStorage`)가 행 하나씩이다.
- **읽기/쓰기**: `read()`는 `JSON.parse`, `write()`는 `INSERT ... ON CONFLICT DO UPDATE`. 스키마 검증은 없다.
- **트랜잭션 메서드**: `setDropState`, `setPotionSessionState`, `persistWeeklySnapshot`, `persistBootstrapData`, `replaceAppState`는 `database.transaction()`으로 원자적이다. electron-store 구현은 여러 키를 `store.set(객체)` 한 번(파일 쓰기 한 번)으로 저장한다.
- **부분 갱신**: `store.ts` 파사드의 `patchSettings()`·`patchResetTimestamps()`는 Main에서 읽고 합치고 쓴다.
- **스키마 버전 관리 없음**: 필드 추가는 선택 필드(`?`)와 로드 시 정규화(`normalizeBossEntry()`, `normalizeEntry()` 등)로 흡수한다. 저장 형식이 바뀌면 앱 시작 보정(`runStartupMigrations()`)과 가져오기 보정(`applySnapshotData()`)에서 변환하고 백업 형식 버전을 올린다.
- **디버그 조회**: 설정 → 테스트 옵션의 DB 검색은 `store:search-db-records` → `searchSqliteDebugRecords()`가 읽기 전용 연결을 따로 열어 `LIKE` 검색한다.

### 4.5 IPC 브리지 & 외부 API 게이트웨이

**Preload 노출 방식** (`src/preload/index.ts`): 도메인별 객체 9개(`storeApi`, `nexonApi`, `devApi`, `updaterApi`, `authApi`, `syncApi`, `backupApi`, `appApi`, `pipApi`)와, 이를 모두 합친 레거시 호환 객체 `api`를 노출한다. 임의 채널을 부를 수 있는 `window.electron`은 노출하지 않는다. 창은 `sandbox: true`이고 preload는 `electron` 모듈만 쓴다. 컴포넌트는 `window.api` 대신 `services/bridge.ts`의 도메인 객체(`storeApi`, `nexonApi`, `appApi` 등)를 쓴다. Main의 모든 핸들러는 `handleTrusted()`(`ipc/trustedIpc.ts`)로 앱 자체 화면에서 온 요청만 받는다. 새 API를 추가할 때는 `index.ts`의 도메인 객체와 `index.d.ts`의 인터페이스를 함께 고쳐야 하며, `api`는 스프레드로 자동 합쳐진다.

**Nexon 클라이언트** (`nexonFetch()` in `src/main/lib/nexonClient.ts`):

| 항목      | 값                                                                                                                                                                                                      |
| :-------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Base URL  | `https://open.api.nexon.com/maplestory/v1`, 헤더 `x-nxopen-api-key`                                                                                                                                     |
| API 키    | 매 호출마다 `store.getSettings().apiKey`를 읽음. 없으면 `requireApiKey()`가 한국어 오류를 던짐 (`getItemImage()`만 `null` 반환)                                                                         |
| 타임아웃  | 12초 (`AbortController`)                                                                                                                                                                                |
| 재시도    | 최대 2회. 408/425/429/500/502/503/504와 `AbortError`·`TypeError`만. 지연은 `Retry-After` 우선, 없으면 700ms × 시도 번호                                                                                 |
| 오류 매핑 | 응답 본문 `error.name`으로 분류한 `NexonApiError`(`nexonErrors.ts`): OPENAPI00003 → 캐릭터 없음, 00005 → API 키 오류(HTTP 400), 00009 → 데이터 준비 중, 00010·00011 → 점검, 이름 없는 400 → 캐릭터 없음 |
| 특수 처리 | `getDatedCharacterResource()`·`getSchedulerCharacterState()`는 `isMissingDataError()`(캐릭터 없음·잘못된 파라미터·데이터 준비 중)만 `null`로 바꾸고 API 키 오류는 그대로 던짐                           |
| 병렬 호출 | `getCharacterSkill()`은 스킬 등급 11개를 동시에 조회해 스킬별 최고 레벨만 병합                                                                                                                          |

**Renderer 쪽 대량 조회 패턴**: 스펙 페이지의 `fetchCharacterSpecData()`는 15개 엔드포인트를 `Promise.allSettled`로 동시에 부르고(부분 실패 허용), 랭킹은 최근 7일을 날짜별로 거슬러 가며 순차 조회한다. 캐릭터 히스토리는 기간이 90일을 넘으면 90개 날짜를 고르게 뽑아 6개씩 병렬 조회하고, `requestIdRef`로 늦게 끝난 이전 조회 결과를 버린다(`CharacterHistoryPage.tsx`).

---

## 5. 데이터 계층 및 외부 의존성

### 5.1 데이터 모델

모든 엔티티는 `src/shared/types.ts`에 있다. 관계는 외래 키 제약이 아니라 id 문자열 참조이며, 정합성은 스토어 코드가 지킨다.

```mermaid
erDiagram
  Character ||--o{ CharacterBossEntry : "bosses 배열"
  BossTemplate ||--o{ CharacterBossEntry : "bossKey"
  BossPreset ||--o{ CharacterBossEntry : "bosses 배열"
  Character ||--o{ DropRecord : "characterId"
  DropItem ||--o{ DropRecord : "dropItemId"
  Character ||--o{ LedgerEntry : "characterId 선택"
  Character ||--o{ PotionSessionEntry : "characterId 선택"
  LedgerEntry ||--o| PotionSessionEntry : "ledgerEntryId"
  Character ||--o{ CharacterProgressSnapshot : "characterId"
  WeeklyIncomeRecord ||--o{ WeeklyIncomeBossIncome : "bossIncomes"
  WeeklyIncomeRecord ||--o{ WeeklyIncomeDropItem : "dropItems"
  WeeklyIncomeRecord ||--o{ WeeklyIncomeCharacterIncome : "characterIncomes"
  Character {
    string id PK "앱 내부 uuid"
    string ocid "Nexon 식별자, 동일성 판정"
    string bossMode "manual 또는 auto"
  }
  DropRecord {
    string weekKey "귀속 주차"
    number snapshotPrice "기록 시점 시세"
    number partySize "분배 인원"
  }
  WeeklyIncomeRecord {
    string weekKey "목요일 KST 날짜"
    number crystalIncome "12, 90 한도 적용 결정 수익"
    number dropIncome "드롭 수익"
    number ledgerNet "가계부 순액"
  }
  LedgerEntry {
    string type "income 또는 expense"
    string category "수입 또는 지출 카테고리"
    number amount "메소"
  }
```

| 엔티티                       | 저장 키                    | 비고                                                                                 |
| :--------------------------- | :------------------------- | :----------------------------------------------------------------------------------- |
| `Character`                  | `characters`               | 배열 순서 = 화면 순서(`reorderCharacters`). 수동 모드 백업을 내장                    |
| `AppSettings`                | `settings`                 | API 키, 목표 자산, 시즌 보스 가격, 솔 에르다 시세, 닉네임·프로필 이미지(data URL)    |
| `ResetTimestamps`            | `resetTimestamps`          | 기본값 `2000-01-01T00:00:00.000Z`                                                    |
| `DropItem`                   | `dropItems`                | 시세 변경 시 이전 가격을 `priceHistory`에 자동 누적                                  |
| `DropRecord`                 | `dropRecords`              | 이번 주(및 결산에 흡수되지 않은) 드롭 기록                                           |
| `WeeklyIncomeRecord`         | `incomeHistory`            | 주간 결산. 개수 제한 없이 보존, 빈 주차는 만들지 않음                                |
| `WeeklyIncomeRecord \| null` | `pendingWeeklyResetRecord` | 결산 팝업 대기 레코드                                                                |
| `BossPreset`                 | `bossPresets`              | 저장 시 클리어 상태를 비움                                                           |
| `LedgerEntry`                | `ledgerEntries`            | `LedgerCategory`에 레거시 카테고리 문자열 포함                                       |
| `CharacterProgressSnapshot`  | `characterProgressHistory` | 스펙 조회 시 캐릭터당 KST 하루 1개로 upsert                                          |
| `PotionSessionEntry`         | `potionSessionEntries`     | 옛 `potionType` 필드는 `durationMinutes`로 정규화 후 즉시 재저장                     |
| `DropStorageItem`            | `dropStorage`              | 드롭 보관함(판매·사용 전). 백업·클라우드에는 선택 키라 예전 데이터엔 없음(빈 보관함) |

### 5.2 캐싱 전략

| 캐시                 | 위치                                                               | 키 / 무효화                                                                                                                                                           |
| :------------------- | :----------------------------------------------------------------- | :-------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 강화 기록 일 단위    | `enhance-history-cache.db` `history_day` 테이블                    | `(ouid, type, date)` + `schema_version`. 하루가 끝나고 1시간 지난 날짜만 저장. 불변 데이터로 보고 무효화하지 않음(요청 옵션 `forceRefresh`는 있으나 현재 호출부 없음) |
| 스킬 아이콘          | `userData/skill-icon-cache/<sha1(url)>.bin, .json`                 | URL 해시. `forceRefresh` 옵션으로 재다운로드, 넥슨 플레이스홀더 이미지는 sha256으로 걸러 저장 안 함                                                                   |
| 아이템 이미지 URL    | Main 메모리 `itemImageCache` (Map)                                 | 소문자 이름. 프로세스 수명 동안 유지되며 실패도 `null`로 캐시                                                                                                         |
| 진행 중 요청 병합    | `pendingItemImageRequests`, `pendingSkillIconRequests`, `inFlight` | 같은 키 동시 요청을 하나의 Promise로 공유                                                                                                                             |
| 장비 아이콘 카탈로그 | Renderer 동적 import 청크 (`loadItemCatalog()`)                    | 앱 빌드 시점 고정. 게임 패치 후 재생성                                                                                                                                |
| 보스 이미지          | `import.meta.glob(..., { eager: true })`                           | 빌드 시점 고정                                                                                                                                                        |

### 5.3 외부 시스템 경계

| 시스템          | 경계 파일                                                         | 인증                                                                                                                                                  | 실패 시 동작                                                  |
| :-------------- | :---------------------------------------------------------------- | :---------------------------------------------------------------------------------------------------------------------------------------------------- | :------------------------------------------------------------ |
| Nexon Open API  | `nexonClient.ts`, `enhanceHistoryService.ts`, `skillIconCache.ts` | 사용자가 입력한 API 키 (기기 로컬 전용, 클라우드·백업 제외)                                                                                           | 재시도 후 한국어 `Error` → IPC로 Renderer에 reject 전달       |
| Supabase        | `services/supabaseClient.ts`, `repository/syncEngine.ts`          | 이메일/비밀번호, 세션은 `supabase-auth.json`에 `safeStorage`로 암호화해 저장, RLS `auth.uid() = user_id`                                              | `{ success: false, error }` 결과 객체로 반환(throw 안 함)     |
| GitHub Releases | `lib/updater.ts`                                                  | 없음. 공개 릴리스 저장소 `th0079/maplestory-income-releases`를 `resources/app-update.yml`(electron-builder가 `build.publish` 첫 항목으로 생성)로 읽음 | `update:error` 이벤트, `latest.yml` 404 등은 안내 문구로 변환 |

**빌드 시 주입 상수** (`electron.vite.config.ts`의 `define`):

| 상수                                        | 대상                                | 원천                                                                          |
| :------------------------------------------ | :---------------------------------- | :---------------------------------------------------------------------------- |
| `__SUPABASE_URL__`, `__SUPABASE_ANON_KEY__` | Main (Renderer에도 정의되나 미사용) | 개발 모드이고 dev 값이 있으면 `VITE_SUPABASE_DEV_*`, 아니면 `VITE_SUPABASE_*` |
| `__IS_DEV_CLOUD__`                          | Main, Renderer                      | 위 dev 클라우드 사용 여부                                                     |
| `__APP_VERSION__`                           | Renderer                            | `package.json` version                                                        |

### 5.4 빌드·배포 파이프라인

```mermaid
flowchart LR
  WB["작업 브랜치"] --> MN["main 병합 + CHANGELOG + 버전 태그"]
  MN -- "git push 태그 v*" --> GA["GitHub Actions release.yml<br/>windows-latest, Node 22"]
  GA --> S1["npm ci"]
  S1 --> S2["npm run release<br/>typecheck → electron-vite build<br/>→ electron-builder --win --publish always"]
  S2 --> REL[("GitHub Release: 공개 릴리스 저장소<br/>Maple-Income-Setup-X.Y.Z.exe, latest.yml")]
  GA --> S3["update-release-notes.mjs<br/>CHANGELOG 해당 버전 섹션을 릴리스 본문에 반영"]
  REL -- "electron-updater (공개 저장소)" --> APP["설치된 앱"]
```

- 브랜치 푸시와 PR은 `ci.yml`이 `npm ci` → typecheck → `lint:app` → `npm test`를 돌린다(windows-latest). 패키징 빌드는 태그 릴리스에서만 한다.
- `supabase-keep-alive.yml`이 3일마다 live·dev 두 Supabase 프로젝트의 `user_snapshots`를 조회해 무료 티어 일시정지를 막는다.
- **패키징 설정은 `package.json`의 `build` 필드 하나다.** `files`는 화이트리스트(`out/**/*`, `resources/**/*`, `CHANGELOG.md`, `package.json`)이고 원본 보관용 `resources/BossAsset/`·`resources/Drop/`은 뺀다.  프로덕션 `node_modules`는 electron-builder가 따로 넣는다. `appId`(`com.electron.maplestory-income`)와 `win.artifactName`은 설치 식별자·업데이트 파일 이름이라 바꾸지 않는다.
- **릴리스는 `build.publish`의 공개 릴리스 저장소(`th0079/maplestory-income-releases`)에 올라간다.** 이 설정으로 `app-update.yml`이 만들어져 설치된 앱은 토큰 없이 업데이트를 확인한다. CI는 이 저장소 쓰기 권한 PAT(`GH_RELEASE_TOKEN` 시크릿)으로 게시하고, 앱 번들에는 토큰이 없다. v2.32.0은 옛 설치본(v2.31.0 이하, 비공개 소스 저장소를 토큰으로 조회)이 받을 수 있도록 소스 저장소에도 올렸고, 그 뒤 버전은 공개 저장소에만 올린다. 옛 설치본은 소스 저장소에서 v2.32.0을 받은 뒤 공개 저장소로 넘어온다.

---

## 6. 특이 설계 패턴, 예외 처리, 기술 부채

> 2026-09-28 기술 부채 해소 작업을 반영한 현재 상태다. 작업 전 목록, 결정 사항(D1~D6), 작업별 조치와 검증은 [`.planning/TECH_DEBT_PLAN.md`](../.planning/TECH_DEBT_PLAN.md)의 §1·§12에 있다.

### 6.1 계층별 에러 처리 전략

| 계층 / 모듈              | 전략                                                                                                                                                                                                       |
| :----------------------- | :--------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 화면 렌더링              | 최상위 `AppErrorBoundary`(메인 창·사냥 위젯)가 잡아 "다시 불러오기" 화면을 보여 준다. 창 전체가 하얗게 되지 않는다                                                                                         |
| Renderer 비동기 오류     | `window`의 `unhandledrejection`을 `reportError()`(`utils/errorReporting.ts`)가 로그에 남기고 화면 아래 알림(`noticeStore`·`NoticeToast`, 같은 문구 10초 중복 방지)으로 보여 준다                           |
| 스토어 저장              | 저장 실패는 `reportPersistError()`로 알린다. 화면 상태는 유지해 다음 저장 때 다시 시도된다. 불러오기 전 저장은 `assertLoaded()`(`stores/storeGuards.ts`)가 거부한다(빈 목록으로 기존 데이터를 덮지 않도록) |
| Nexon 호출               | 응답 본문의 `error.name`(OPENAPI000xx)으로 분류한 `NexonApiError`(`code`)를 던진다. 날짜별 조회는 `isMissingDataError()`에 해당하는 경우만 `null`로 바꾼다 (`main/lib/nexonErrors.ts`)                     |
| Auth / Sync / Backup IPC | 예외를 잡아 `{ success, error, skipped?, canceled? }` 결과 객체로 반환. Renderer는 결과 객체로 분기                                                                                                        |
| Store IPC                | 인자 모양 검사(`ipc/validators.ts`) 후 실행. 실패는 채널명과 함께 로그에 남기고 Renderer로 reject                                                                                                          |
| 저장소 초기화            | SQLite를 열지 못했는데 저장 파일이 있으면 **읽기 전용**으로 열고 창이 뜬 뒤 대화상자로 안내한다(`getRepositoryWarning()`). 저장 파일이 없을 때(첫 실행)만 electron-store로 폴백                            |
| 캐시 계층                | best-effort: 캐시 DB·파일 실패는 로그만 남기고 원본 조회로 진행 (`getCacheDb()`, `readCachedSkillIcon()`)                                                                                                  |
| 부분 실패 허용 조회      | `Promise.allSettled` + 필드별 `null` (스펙 조회, 캐릭터 새로고침, 스케줄러 일괄 동기화)                                                                                                                    |
| 주간 스케줄러            | `tickCheck().catch(...)`로 로그만 남기고 다음 틱에 재시도                                                                                                                                                  |
| 부트스트랩               | `init()` 전체를 try/catch + 4초 안전 타임아웃. 타임아웃 뒤에도 불러오기가 안 끝났으면 "불러오는 중" 배너를 띄우고, 스토어는 불러오기 전 저장을 거부한다                                                    |
| Main 프로세스            | `uncaughtException`·`unhandledRejection`·`render-process-gone`·`child-process-gone`을 로그로 남긴다 (`main/index.ts`)                                                                                      |
| 로깅                     | `main/lib/logger.ts`(electron-log): Main 모든 모듈이 scope 로거를 쓰고, Renderer console 출력도 같은 파일(`userData/logs/main.log`, 5MB)에 남는다. 설정 → "로그 폴더 열기"                                 |

### 6.2 트랜잭션·원자성 전략

| 작업                                                  | 원자성                                                                                            |
| :---------------------------------------------------- | :------------------------------------------------------------------------------------------------ |
| 주간 결산 (`persistWeeklySnapshot`)                   | SQLite 트랜잭션 1개. 빈 주차(`snapshotRecord: null`)는 결산·대기 결산 없이 초기화만 반영          |
| 드롭 기록 + 히스토리 (+ 아이템 목록)                  | `setDropState` 트랜잭션 1개. 아이템 병합·이름 변경·삭제·불러오기 보정은 아이템 목록까지 함께 쓴다 |
| 클라우드 불러오기·백업 가져오기 (`applySnapshotData`) | `replaceAppState` 11개 키 트랜잭션 1개. 끝나면 모든 창에 `store:replace-app-state` 알림           |
| 사냥 기록 + 가계부                                    | `setPotionSessionState` 트랜잭션 1개 (앱 수준 보상 롤백 없음)                                     |
| 설정·초기화 시각                                      | `store:patch-settings`·`store:patch-reset-timestamps`: Main이 읽고 합치고 쓰는 부분 갱신          |
| 일반 스토어 액션                                      | 키 1개 전체 덮어쓰기. 캐릭터는 직렬 큐 + 주간 초기화 이후 오래된 저장 거부                        |

**작성자가 여럿인 공유 상태**: 같은 키를 Main(주간 초기화), 메인 창, 사냥 위젯이 쓴다. 완충 장치는 ① 시간 기반 상태 판정, ② `store:changed`(채널별 변경 키 표 `shared/storeChanges.ts`)와 `weekly-reset-applied` 브로드캐스트 후 재로딩, ③ 캐릭터 저장에 `baseWeeklyReset`을 함께 보내 Main이 주간 초기화 이후의 오래된 저장을 거부, ④ `characterStore.load()`가 읽는 동안 저장이 있었으면 읽은 결과를 버림, ⑤ 설정·초기화 시각의 부분 갱신이다. 키별 버전(낙관적 잠금)은 없으므로 캐릭터 외 목록 키는 여전히 마지막 쓰기가 이긴다.

### 6.3 비직관적인 설계 결정

1. **월간 수동 잠금은 `manualLockMonth`(KST `YYYY-MM`)로 저장한다.** 예전 버전은 `clearedAt`에 `'<월초>#locked'`(수동)와 `'<실제 처치 시각>#locked'`(자동)를 붙였다. 자동 잠금은 실제 처치라 그 주의 수익이다. 새 데이터에는 접미사가 없지만, 과거 결산의 `bossIncomes[].clearedAt`과 옛 백업·클라우드 데이터에는 남아 있을 수 있어 읽는 쪽은 `isManualMonthlyLock()`으로 구분하고, 저장된 캐릭터·프리셋은 `migrateLegacyLock()`으로 변환한다(`shared/bossLock.ts`).
2. **`isCleared`·`clearState`는 판정 결과를 저장해 두는 값이다.** 판정은 `getEntryClearState(entry, resetType, now)`(수동 잠금 → 처치 시각)로 하고, `normalizeBossEntry()`가 불러오기·저장 때 결과를 채운다. 구버전 호환 때문에 필드는 남겨 둔다.
3. **앱 시작 보정은 매번 돈다.** `runStartupMigrations()`가 주간 초기화보다 먼저 과거 결산의 수동 잠금 수익 보정과 잠금 형식 변환을 시도한다. 고칠 것이 없으면 아무것도 쓰지 않고, 고칠 때는 `userData/backups/auto-*.json`에 전체 백업을 먼저 남긴다.
4. **결산 팝업은 사용자가 닫을 때까지 유지한다.** 앱이 꺼진 동안의 초기화도 다음 실행 때 가장 최근의 빈 주차가 아닌 결산을 한 번 보여 준다. 결산 기록에 더 최신 주차가 생기면 오래된 대기 결산을 지운다. 대기 결산은 클라우드 스냅샷에 포함되므로 다른 기기에서 불러오면 그 기기에서도 한 번 뜰 수 있다.
5. **폴링 대신 이벤트로 다시 불러온다.** 절전·화면 잠금 해제(`app:resumed`)와 창 포커스(30초 간격 제한)에 캐릭터를 다시 불러와 날짜 경계를 확인한다.
6. **가상 시간 테스트 모드는 Main이 주인이다.** 가상 시각을 `userData/virtual-time.json`에 저장하고, 켤 때 실제 데이터 전체를 `virtual-time-backup.json`(백업 파일 형식)으로 남겼다가 끌 때 백업 가져오기와 같은 경로로 되돌린다. Renderer는 시작할 때 `dev:get-virtual-now`로 시계를 맞추며, `getNow()`는 동기 함수라 localStorage 캐시를 읽는다.
7. **Renderer는 샌드박스 창이다.** preload는 `electron` 모듈만 쓰고, 모든 IPC 핸들러는 `handleTrusted()`로 앱 자체 화면(file:// 또는 개발 서버)에서 온 요청만 받는다.

### 6.4 기술 부채 및 위험 (현재)

| #   | 항목                        | 상태                     | 현재 내용                                                                                                                                                                                                                                  |
| :-- | :-------------------------- | :----------------------- | :----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | 수동 잠금 월간 보스 결산    | 해결                     | 결산에서 수동 잠금 제외, 과거 결산 보정(시작 시·가져오기 시), 잠금 모델 교체                                                                                                                                                               |
| 2   | `electron-builder.yml` 무시 | 해결                     | `package.json#build` 단일화, `files` 화이트리스트(로컬 빌드 app.asar 140MB → 28MB, 소스·비밀 파일 제외)                                                                                                                                    |
| 3   | GitHub 읽기 토큰 번들 포함  | **해결, 운영 작업 남음** | 업데이트 피드를 공개 릴리스 저장소로 옮겨 새 번들에는 토큰이 없다(설치 파일로 확인). v2.32.0에서 적용, 이후 버전은 공개 저장소에만 게시. 옛 설치본이 v2.32.0 이상으로 넘어온 뒤 기존 토큰 폐기가 남았다(`.planning/TECH_DEBT_PLAN.md` §12) |
| 4   | 주간 결산 52개 보존         | 해결                     | 한도 제거, 빈 주차 생략. `incomeHistory`는 SQLite 한 행 JSON이므로 몇 MB를 넘으면 주차별 테이블 분리를 검토                                                                                                                                |
| 5   | 수익 규칙 4곳 중복          | 해결                     | `shared/crystalIncome.ts` 하나로 통합. 실데이터 과거 결산 21건 재계산 일치                                                                                                                                                                 |
| 6   | 꺼진 동안 초기화 팝업 억제  | 해결                     | 6.3 #4                                                                                                                                                                                                                                     |
| 7   | 동시 작성자 갱신 손실       | 완화                     | 6.2의 ③~⑤. 키별 버전은 없음                                                                                                                                                                                                                |
| 8   | IPC 런타임 검증 부재        | 해결                     | 인자 모양 검사, 요청 출처 확인, `window.electron` 제거, 샌드박스                                                                                                                                                                           |
| 9   | 자동화 테스트·PR CI 부재    | 부분 해결                | Vitest(`npm test`, TZ=UTC, 스토어 테스트용 가짜 window)와 `ci.yml`. 저장소 구현·컴포넌트·E2E 테스트는 아직 없음                                                                                                                            |
| 10  | 클라우드/백업 부분 원자성   | 해결                     | `replaceAppState`                                                                                                                                                                                                                          |
| 11  | Nexon 400 문자열 결합       | 해결                     | 오류 코드 분류. 잘못된 API 키(400 + OPENAPI00005)를 캐릭터 없음으로 보이던 문제도 수정                                                                                                                                                     |
| 12  | 대형 컴포넌트               | 진행 중                  | 컴포넌트의 `window.api` 직접 호출 제거, 수익 계산 분리 완료. 나머지 분해는 "수정할 때마다 조금씩" 규칙으로 이어 간다                                                                                                                       |

기타 정리 대상은 모두 반영했다: 운영 로그 파일, 세션 파일 암호화(`safeStorage`), KST 시각 계산 공유화(`shared/kstTime.ts`)와 OS 시간대 의존 제거, 개발 DB 시딩(`VACUUM INTO`), 템플릿 잔재·ESLint 설정 모순·옛 복구 스크립트 삭제, Renderer 전용 라이브러리의 `devDependencies` 이동.

남아 있는 알려진 동작:

- 이미 결산이 있는 주차를 다시 결산하면 현재 상태로 덮어쓴다(`saveWeeklySnapshot()`의 upsert). 가상 시간을 앞뒤로 옮길 때처럼 주간 초기화 시각이 되돌아간 경우에만 생긴다.
- electron-store 레거시 파일 `app-data.json`은 모듈을 불러올 때 항상 만들어진다.

---

## 7. 변경 작업 레시피

### 7.1 새 영속 필드 추가

새 최상위 키(예: `fooEntries`)를 추가할 때 수정할 곳:

1. `src/shared/types.ts`: 엔티티 타입, `AppStore`, `BackupData`.
2. `src/main/repository/appRepository.ts`: `AppRepository`에 get/set, `AppStateSnapshot`(전체 교체용)에 키 추가. 필요하면 `BootstrapPersistenceInput`.
3. `src/main/repository/sqliteRepository.ts`: `AppStateRecordMap`, `DEFAULT_APP_STATE`, get/set.
4. `src/main/repository/electronStoreRepository.ts`: `defaults`, get/set.
5. `src/main/repository/repositoryResolver.ts`: `AppStateSnapshot`, `readSnapshot()`, `hasMeaningfulAppState()`.
6. `src/main/store.ts`: 파사드 위임 추가.
7. `src/main/ipc/storeHandlers.ts`: `store:get-*`/`store:set-*` 등록. 저장 채널은 `src/shared/storeChanges.ts`(창 간 알림용 변경 키)와 `src/main/ipc/validators.ts`(인자 모양 검사)에도 등록한다(누락하면 `storeHandlers.test.ts`가 실패).
8. `src/preload/index.ts`의 `storeApi`와 `src/preload/index.d.ts`의 `StoreBridgeAPI`.
9. `src/main/repository/snapshotData.ts`: `collectSnapshotData()`, `ARRAY_KEYS`, `applySnapshotData()` (클라우드·백업 포함 여부 결정).
10. `src/renderer/src/stores/`: 스토어 생성, `App.tsx` 부트스트랩과 `authStore.reloadAllStores()`에 `load()` 추가.
11. 가상 시간 테스트 모드의 백업은 Main이 백업 파일 형식(`buildSnapshotFile()`)으로 남기므로, 9번에서 스냅샷에 넣으면 자동으로 포함된다.
12. 목록 전체를 저장하는 스토어 동작은 시작할 때 `assertLoaded(get().loaded)`를 부른다.

### 7.2 새 Nexon API 추가

`nexonClient.ts`에 함수 추가 → `apiHandlers.ts` 배열에 `{ channel: 'api:...', handler }` 등록 → `preload/index.ts`의 `nexonApi`와 `index.d.ts`의 `NexonBridgeAPI` 갱신 → 응답 타입을 `src/shared/types.ts`에 추가 → Renderer에서 `nexonApi.*`로 호출. 날짜 파라미터를 받는 조회라면 "캐릭터 없음"을 `null`로 바꾸는 `getDatedCharacterResource()` 패턴을 따른다.

### 7.3 게임 패치 반영 (보스 가격·신규 보스)

- 가격·보스 목록: `src/shared/data/boss_data.json` (Main·Renderer 공용 원천, `shared/bossRegistry.ts`가 읽는다).
- 신규 보스 이미지: `assets/boss/`에 파일 추가 후 `utils/bossData.ts`의 `BOSS_FILE_MAP`.
- 파티 인원 상한: `BOSS_MAX_PARTY`. 스케줄러 API 표기가 다르면 `schedulerBossMapper.ts`의 `ALIAS_MAP`.
- 드롭 아이템: `utils/bossDropData.ts`, 이미지는 `assets/drop/` + `utils/dropItemImage.ts`.
- 장비 아이콘: 게임 패치 후 다시 생성해 커밋.
- 패치 노트 메모는 `.planning/updates/`에 남기는 관례가 있다.

### 7.4 리셋·수익 규칙을 바꿀 때 함께 봐야 할 파일

- 수익 규칙: `src/shared/crystalIncome.ts` 하나 (결산·실시간 수익·수익 현황·대시보드가 공유).
- 시각·주차 계산: `src/shared/kstTime.ts` (Renderer `utils/resetTracker.ts`는 가상 시간을 기본값으로 감싼다).
- 월간 잠금: `src/shared/bossLock.ts`, 판정은 `getEntryClearState()`.
- 초기화: Main `src/main/resetScheduler.ts`·`src/main/lib/weeklyReset.ts`(주간), Renderer `stores/characterStore.ts`의 `resetBossEntry()`(일간·월간).
- 테스트: 같은 폴더의 `*.test.ts`. 시간 경계는 명시한 `now`와 TZ=UTC로 검증하고, 실제 앱에서는 설정 → 테스트 옵션의 가상 시간 프리셋("내일 일간 리셋" 등)으로 확인한다.

### 7.5 작업 규칙 요약 (AGENTS.md)

- 인코딩 UTF-8(BOM 없음), 줄바꿈 LF, Prettier(작은따옴표, 세미콜론 없음, 100자).
- 브랜치 `<feat|fix|refactor|docs>-<kebab-case>`, 커밋 `<type>: <요약> (vX.Y.Z)`, 배포는 태그 푸시.
- 메소 입력란에는 `KoreanAmountHint` + `formatMesoInput()`, 금액 표기는 `formatMeso()`·`toKoreanAmount()`로 조/억/만 상위 단위 올림 (로컬 `Claude.md`에만 있는 규칙, [부록 C](#부록-c-기존-문서와의-차이-문서-드리프트)).
- UI 문구와 코드 주석은 한국어가 기본이다.

---

## 부록 A. IPC 채널 전체 목록

Renderer → Main (`ipcRenderer.invoke` / `handleTrusted` — 앱 자체 화면에서 온 요청만 처리):

| 접두어       | 채널                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 | 등록 위치                                             |
| :----------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :---------------------------------------------------- |
| `store:` 28  | `get/set-characters`(저장은 `baseWeeklyReset` 옵션), `get/set/patch-settings`, `get/set/patch-reset-timestamps`, `get/set-drop-items`, `get/set-drop-records`, `get/set-income-history`, `set-drop-state`, `get/set-pending-weekly-reset-record`, `get/set-boss-presets`, `get/set-ledger-entries`, `get/set-character-progress-history`, `get/set-potion-session-entries`, `set-potion-session-state`, `set-bootstrap-data`, `search-db-records`                                                                                                                    | `ipc/storeHandlers.ts`                                |
| `api:` 28    | `lookup-character`, `get-character-equipment`, `get-item-image`, `get-character-stat(-by-date)`, `get-character-basic(-by-date)`, `get-character-popularity`, `get-overall-ranking`, `get-class-ranking`, `get-hexa-matrix(-stat)`, `get-symbol-equipment`, `get-union(-by-date)`, `get-union-artifact`, `get-union-champion`, `get-union-raider`, `get-ability`, `get-set-effect`, `get-other-stat`, `get-link-skill`, `get-v-matrix`, `get-enhance-history-day`, `get-ouid`, `get-character-skill`, `get-cached-skill-icon`, `prefetch-skill-icons`, `get-scheduler-character-state` | `ipc/apiHandlers.ts`                                  |
| `auth:` 6    | `is-configured`, `get-session`, `get-user`, `sign-up`, `sign-in`, `sign-out`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         | `ipc/authHandlers.ts`                                 |
| `sync:` 4    | `upload-local`, `pull-cloud`, `check-cloud-has-data`, `get-cloud-saved-at`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           | `ipc/authHandlers.ts`                                 |
| `backup:` 3  | `export`, `import`, `save-image`(공유 PNG 저장)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | `ipc/backupHandlers.ts`                               |
| `updater:` 4 | `check`, `show-changelog`, `download`, `install`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     | `main/index.ts`                                       |
| `pip:` 3     | `open-hunting`, `set-always-on-top`, `set-compact` (뒤의 두 채널은 위젯 창에서 온 요청만 처리)                                                                                                                                                                                                                                                                                                                                                                                                                                                                       | `lib/huntingPipWindow.ts`                             |
| 기타 6       | `app:confirm-exit`, `app:open-logs-folder`, `app:set-window-background`, `app:set-title-bar-colors`, `dev:get-virtual-now`, `dev:set-virtual-now`                                                                                                                                                                                                                                                                                                                                                                                                                    | `mainWindow.ts`, `main/index.ts`, `resetScheduler.ts`, `lib/titleBarColors.ts` |

Main → Renderer (`webContents.send`):

| 이벤트                                                                                                                   | 발신                                                                                 | 수신                                                                                  |
| :----------------------------------------------------------------------------------------------------------------------- | :----------------------------------------------------------------------------------- | :------------------------------------------------------------------------------------ |
| `weekly-reset-applied` (결산 또는 `null`)                                                                                | `resetScheduler.broadcastWeeklyReset()` — 초기화 처리 후 한 번                       | `App.tsx` (`appApi.onWeeklyResetApplied`)                                             |
| `store:changed` (채널 이름)                                                                                              | `storeHandlers`(저장 채널 처리 후), `applySnapshotData()`(`store:replace-app-state`) | `App.tsx`, `HuntingPip` (`pipApi.onStoreChanged`, 변경 키는 `shared/storeChanges.ts`) |
| `app:resumed`                                                                                                            | `powerMonitor` `resume`·`unlock-screen` (`main/index.ts`)                            | `App.tsx` (`appApi.onResumed`)                                                        |
| `app:request-exit`                                                                                                       | 메인 창 `close` 이벤트                                                               | `App.tsx` (`appApi.onRequestExit`)                                                    |
| `update:available`, `update:not-available`, `update:downloading`, `update:progress`, `update:downloaded`, `update:error` | `lib/updater.ts`                                                                     | `App.tsx`, `Settings`                                                                 |

## 부록 B. 로컬 저장 위치

`userData` = Electron `app.getPath('userData')` (개발 모드는 `userData/dev`).

| 파일 / 키                                                    | 내용                                                                                                                                             |
| :----------------------------------------------------------- | :----------------------------------------------------------------------------------------------------------------------------------------------- |
| `app-data.db` (+ `-wal`, `-shm`)                             | 앱 데이터 전체 (개발: `app-data.dev.db`)                                                                                                         |
| `app-data.json`                                              | electron-store 레거시 파일. 모듈 로드 시 항상 생성됨                                                                                             |
| `enhance-history-cache.db`                                   | 강화 기록 일 단위 캐시 (개발: `.dev.db`)                                                                                                         |
| `supabase-auth.json`                                         | Supabase 세션(액세스·리프레시 토큰), `safeStorage`로 암호화(`enc:v1:`) (개발: `.dev.json`)                                                       |
| `skill-icon-cache/`                                          | 스킬 아이콘 바이너리 + 메타데이터                                                                                                                |
| `logs/main.log`                                              | Main 전체와 Renderer console 로그 (5MB). 설정 → 로그 폴더 열기                                                                                   |
| `backups/auto-*.json`                                        | 앱 시작 보정이 데이터를 고치기 전에 남긴 전체 백업(백업 가져오기로 복원 가능)                                                                    |
| `virtual-time.json`, `virtual-time-backup.json`              | 가상 시간 테스트 모드의 가상 시각과, 켜기 전 실제 데이터 백업                                                                                    |
| `localStorage` `theme`                                       | 테마 7종(기본 다크)·커스텀 4색 `customTheme`. 설정 DB·백업·클라우드 제외, 없으면 예전 `darkMode`를 이어받음                                      |
| `localStorage` `msi.virtualNowIso`, `msi.testOptionsEnabled` | 가상 시각 캐시(주인은 Main)와 테스트 옵션 표시 여부. `msi.testModeSnapshot.v1`은 예전 버전 백업으로, 남아 있으면 시작할 때 한 번 되돌리고 지운다 |
| `localStorage` `msi.cloudLastSavedAt.<userId>`               | 이 기기에서 마지막으로 클라우드에 저장한 시각                                                                                                    |
| `localStorage` `huntingPip.*`                                | 위젯 스톱워치, 마지막 선택 캐릭터·입력 방식, 축소 여부                                                                                           |

## 부록 C. 기존 문서와의 차이 (문서 드리프트)

신규 합류자가 기존 문서를 읽고 헷갈리지 않도록 코드와 다른 서술을 정리했다. 코드가 기준이다.

| 문서                                              | 기존 서술                                                         | 실제 코드                                                                                              |
| :------------------------------------------------ | :---------------------------------------------------------------- | :----------------------------------------------------------------------------------------------------- |
| `README.md`, `.planning/PROJECT.md`               | 계정 **60개** 결정 최적화                                         | `ACCOUNT_CRYSTAL_LIMIT = 90`                                                                           |
| `README.md`, `PROJECT.md`                         | React 18                                                          | React `^19.2.6`                                                                                        |
| `README.md`, `CODEBASE_MAP.md`                    | `sharp`로 스킬 아이콘 캐싱                                        | `skillIconCache.ts`는 `sharp`를 쓰지 않음(`sharp`는 스크립트용 devDependency)                          |
| `README.md`, `PROJECT.md`                         | 종료 시 [저장 후 종료]/[저장하지 않고 종료]/[취소]                | 수정함. `ExitConfirmModal`은 [취소]/[종료]와, 클라우드 미저장 변경이 있으면 [클라우드에 저장하고 종료] |
| `README.md`                                       | API 키가 계정에 저장되어 모든 기기에서 복원                       | API 키는 기기 로컬 전용. 클라우드·백업 모두 제외 (`collectSnapshotData()`)                             |
| `README.md`                                       | 최초 로그인 시 로컬 데이터 일괄 업로드                            | `MigrationConfirmModal`에서 저장/불러오기 중 선택                                                      |
| `PROJECT.md`                                      | 현재 버전 v2.7.4                                                  | 수정함. v2.32.1                                                                                        |
| `.planning/codebase/STACK.md` 등                  | TypeScript 5.9, Electron 39, `tests/` 폴더 존재                   | TypeScript `^6.0.3`, Electron `^41.6.1`, `tests/` 없음                                                 |
| `.planning/codebase/STACK.md`                     | `electron-builder.yml`과 `package.json`의 설정을 함께 맞춰야 함   | 수정함. `electron-builder.yml`은 삭제했고 `package.json#build`만 쓴다                                  |
| `AGENTS.md`(추적) vs `Claude.md`(로컬, gitignore) | 메소 입력 힌트·단위 올림 규칙, 스타일 변경 시 리뷰 생략 규칙 없음 | 로컬 `Claude.md`에만 있음. 다른 개발자·도구는 이 규칙을 볼 수 없음                                     |

## 부록 D. 검증 방법

| 주장                           | 검증                                                                                                                                                                                                                                                                                                     |
| :----------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| #1 잠금 월간 보스 결산 불일치  | esbuild로 `weeklyReset.ts`와 `crystalOptimizer.ts`를 번들해 Node에서 실행. 2026-10-03 KST에 검은 마법사(하드)를 `getLockedMonthlyClearedAt()`으로 잠근 캐릭터 → Renderer 월간 수익 `0`, Main 주차 `2026-10-01` 스냅샷 `665,000,000`                                                                      |
| #2 `electron-builder.yml` 무시 | v2.30.0 릴리스 CI 로그의 `loaded configuration file=package.json ("build" field)`와 산출물명 `Maple-Income-Setup-2.30.0.exe`(package.json 규칙), `app-builder-lib`의 `loadConfig()` 코드. 이 PC에 설치된 v2.29.0의 `resources/app.asar`를 `@electron/asar`로 열어 파일 목록(이름·크기만)을 폴더별로 집계 |
| #6 결산 팝업 억제              | esbuild로 `dropStore.ts`를 번들하고 가짜 `storeApi`(히스토리와 pending에 같은 주차)로 `load()` 실행 → `resetScoreboard = null`, `setPendingWeeklyResetRecord(null)` 호출 확인                                                                                                                            |
| 품질 게이트 현황               | 기준 커밋에서 `npm run typecheck && npm run lint:app` 종료 코드 0                                                                                                                                                                                                                                        |
