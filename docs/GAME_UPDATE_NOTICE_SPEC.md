# 메이플스토리 업데이트 공지 분석 및 1차 키워드 필터링 사양서

## 1. 개요 및 목적

본 문서는 **넥슨 메이플스토리 오픈 API(공지사항 및 업데이트 API)**를 통해 인게임 업데이트 공지를 수집하고, **maplestory-income(메이플 수익 가계부)** 앱에서 사용하는 데이터 및 기능에 영향을 주는 변경점만을 정확하게 추출하기 위한 **1차 키워드 필터링(노이즈 제거) 및 연계 사양**을 정의합니다.

### 핵심 목표

1. **노이즈 95% 이상 고속 차단**: 메이플 공지의 대부분을 차지하는 치장/캐시샵, 단순 출석 이벤트, 뷰티, 그래픽/음향 수정 공지를 0.01초 내에 스킵.
2. **누락(False Negative) 방지**: 앱의 계산식(결정석 가격, 드롭 아이템, 심볼 비용, 유니온 스펙, 스타포스 등)에 영향을 주는 공지는 절대 놓치지 않고 통과.
3. **정형 변경 명세서(`game-update-diff.json`) 연계**: 1차 필터링을 통과한 공지에서 변경점을 추출해 자동/반자동 패치로 연결.

---

## 2. 넥슨 오픈 API 엔드포인트

| API 명                 | HTTP Method | Endpoint                                             | 설명                                                               |
| :--------------------- | :---------- | :--------------------------------------------------- | :----------------------------------------------------------------- |
| **업데이트 공지 목록** | `GET`       | `/maplestory/v1/notice-update`                       | 최신 게임 업데이트 목록 조회 (`notice_id`, `title`, `date`, `url`) |
| **업데이트 공지 상세** | `GET`       | `/maplestory/v1/notice-update/detail?notice_id={id}` | 업데이트 공지 본문 내용(HTML/Text) 상세 조회                       |
| **일반 공지 목록**     | `GET`       | `/maplestory/v1/notice`                              | 정기점검, 긴급점검 등 전체 공지 목록                               |
| **일반 공지 상세**     | `GET`       | `/maplestory/v1/notice/detail?notice_id={id}`        | 일반 공지 상세 본문 조회                                           |

---

## 3. 1차 화이트리스트 키워드 카테고리 상세

### 카테고리 1: 보스 및 결정석 수익 (Boss & Crystal Income) - [최우선]

앱의 핵심 도메인인 보스 처치 체크리스트, 주간/월간 수익 계산, 상위 결정석 판매 최적화 알고리즘에 직접 영향을 미치는 항목입니다.

- **영향 파일**: `src/shared/data/boss_data.json`, `src/renderer/src/utils/crystalOptimizer.ts`, `src/main/lib/weeklyReset.ts`
- **핵심 감지 키워드**:
  - **결정석 시스템**: `강렬한 힘의 결정`, `결정석`, `결정 가격`, `판매 가격`, `결정 판매`, `결정석 가격`
  - **보스 주기/규칙**: `보스 몬스터`, `보스 처치`, `입장 횟수`, `클리어 제한`, `주간 보스`, `월간 보스`, `일일 보스`, `시즌 보스`
  - **난이도 명칭**: `이지`, `노멀`, `하드`, `카오스`, `익스트림`
  - **제한 수치**: `180개`, `12개`, `판매 제한`, `목요일 자정`, `매월 1일`
  - **보스 명칭 (신규 보스 및 난이도 개편 감지)**:
    - _일일/주간/월간 보스 32종 전수_:
      자쿰, 매그너스, 힐라, 파풀라투스, 피에르, 반반, 블러디퀸, 벨룸, 반 레온, 혼테일, 아카이럼, 핑크빈, 시그너스, 카웅, 스우, 데미안, 가디언 엔젤 슬라임, 루시드, 윌, 더스크, 듄켈, 진 힐라, 검은 마법사, 선택받은 세렌, 감시자 칼로스, 최초의 대적자, 카링, 찬란한 흉성, 림보, 발드릭스, 유피테르, 벨로나
    - _시즌 보스 2종_:
      메이린, 카이

---

### 카테고리 2: 보스 드롭 아이템 및 리워드 (Boss Drops & Rewards)

보스별 드롭 아이템 등록, 드롭 수익 정산, 파티 분배금 계산에 영향을 미치는 항목입니다.

- **영향 파일**: `src/renderer/src/utils/bossDropData.ts`, `src/renderer/src/assets/item-catalog.json`
- **핵심 감지 키워드**:
  - **드롭 일반**: `보스 리워드`, `드롭 아이템`, `드롭률`, `보상 개편`, `전리품`, `개인 보상`, `공용 보상`, `파티 분배`
  - **칠흑의 보스 세트**: `창세의 뱃지`, `마력이 깃든 안대`, `루즈 컨트롤 머신 마크`, `몽환의 벨트`, `거대한 공포`, `고통의 근원`, `커맨더 포스 이어링`, `미트라의 분노`, `저주받은 마도서`, `컴플리트 언더컨트롤`
  - **여명의 보스 세트**: `트와일라이트 마크`, `에스텔라 이어링`, `데이브레이크 펜던트`, `가디언 엔젤 링`
  - **에테르넬 세트**: `에테르넬 방어구`, `의지의 에테르넬`, `흉수의 에테르넬`, `환상의 에테르넬`, `욕망의 에테르넬`, `맹세의 에테르넬`, `갈망의 에테르넬`
  - **연마석 / 익셉셔널**: `생명의 연마석`, `신념의 연마석`, `익셉셔널 해머`, `익셉셔널 파츠`
  - **보스 상자 / 재료**: `보스 반지 상자` (백옥, 홍옥, 녹옥, 흑옥, 생명), `놀라운 긍정의 혼돈 주문서`, `환생의 불꽃`, `물방울석`, `소울 에테르`, `원혼`, `단편`, `조각`

---

### 카테고리 3: 심볼 및 지역 보스 증뎀 스펙 (Symbols & Region Specs)

캐릭터 스펙의 심볼 성장 레벨, 일일 퀘스트 요구치, 레벨업 메소 비용, 지역 심볼별 특정 보스 추가 피해(+20%) 계산에 영향을 미치는 항목입니다.

- **영향 파일**: `src/renderer/src/components/CharacterSpec/SymbolEquipment.tsx`
- **핵심 감지 키워드**:
  - **심볼 시스템**: `아케인심볼`, `어센틱심볼`, `그랜드 어센틱`, `심볼 레벨`, `심볼 성장`, `심볼 강화`
  - **비용 및 수치**: `레벨업 비용`, `성장 비용`, `필요 성장치`, `포스`, `ARC`, `AUT`
  - **보스 증뎀 효과**: `추가 데미지`, `보스 공격 시 데미지`, `공격 시 데미지`
  - **심볼 지역명**:
    - _그란디스_: `세르니움`, `아르크스`, `오디움`, `도원경`, `아르테리아`, `카르시온`, `탈라하트`, `기어드락`
    - _아케인리버_: `소멸의 여로`, `츄츄 아일랜드`, `레헬른`, `아르카나`, `모라스`, `에스페라`

---

### 카테고리 4: 캐릭터 스펙 및 유니온 시스템 (Character Spec & Union)

캐릭터 최대 레벨 확장, 유니온 등급 기준, 배치 공격대원 수 계산 공식에 영향을 미치는 항목입니다.

- **영향 파일**: `src/renderer/src/utils/unionInfo.ts`, `src/renderer/src/components/CharacterSpec/`
- **핵심 감지 키워드**:
  - **레벨 시스템**: `최대 레벨`, `레벨 제한 확장`, `최고 레벨` (예: 300 $\rightarrow$ 310 등)
  - **유니온 시스템**: `유니온`, `공격대원`, `공격대원 수`, `유니온 등급`, `노비스`, `베테랑`, `마스터`, `그랜드 마스터`, `슈프림`, `유니온 레이더`
  - **스펙 매트릭스**: `HEXA 매트릭스`, `헥사 스탯`, `솔 에르다`, `V 매트릭스`, `코어 젬스톤`

---

### 카테고리 5: 강화 시스템 및 확률/비용 (Starforce & Enhancement)

스타포스 강화 이력 계산, 성공/실패/파괴 확률 시뮬레이션, 메소 소비 공식에 영향을 미치는 항목입니다.

- **영향 파일**: `src/renderer/src/components/EnhanceHistory/lib/probability.ts`
- **핵심 감지 키워드**:
  - **스타포스 시스템**: `스타포스`, `스타포스 강화`, `성공 확률`, `파괴 확률`, `강화 비용`, `스타포스 비용`
  - **스타포스 규칙**: `파괴 방지`, `스타캐치`, `샤이닝 스타포스`, `15성`, `22성`, `스타포스 1+1`
  - **기타 강화**: `잠재능력`, `에디셔널`, `큐브`, `미라클 타임`, `주문의 흔적`

---

### 카테고리 6: 넥슨 Open API 자체 인프라 변경 (API Infrastructure)

앱이 사용하는 넥슨 오픈 API의 엔드포인트, 파라미터 규격, 응답 필드 명세 변경에 대응하는 항목입니다.

- **영향 파일**: `src/renderer/src/services/nexonService.ts`, `src/main/ipc/storeHandlers.ts`
- **핵심 감지 키워드**:
  - **Open API 명시**: `Open API`, `오픈 API`, `API 점검`, `API 변경`, `엔드포인트`, `파라미터`
  - **호출 도메인**: `character`, `union`, `scheduler`, `item-equipment`, `symbol-equipment`
  - **제한 및 정책**: `호출 제한`, `Rate Limit`, `식별자`, `ocid`

---

## 4. 노이즈 블랙리스트 키워드 (Fast-Drop)

공지 제목 및 본문에 아래 키워드가 주를 이루고, 상기 **화이트리스트 키워드가 단 하나도 포함되지 않은 경우** 즉시 스킵(Drop) 처리합니다.

```typescript
export const FAST_DROP_KEYWORDS = [
  // 캐시샵 및 뷰티
  '로얄스타일',
  '마스터피스',
  '원더베리',
  '골든애플',
  '헤어쿠폰',
  '성형쿠폰',
  '마네킹',
  '스페셜 라벨',
  '코디',
  '뷰티룸',

  // 단순 웹/출석/PC방 이벤트
  '출석체크',
  'PC방 이벤트',
  '선물 지급',
  '넥슨플레이',
  '뷰티 어워즈',
  '댓글 이벤트',
  '스크린샷 이벤트',
  '팬아트 콘테스트',

  // 사운드 및 비주얼 단순 개선
  '배경음악',
  'BGM',
  '보이스',
  '이펙트 연출',
  '일러스트 개선',

  // 단순 텍스트/표기 오타 수정
  '오탈자 수정',
  '툴팁 오류 수정',
  '도움말 문구 수정'
]
```

---

## 5. 앱 내부 소스코드 매핑표

| 카테고리        | 핵심 검출 키워드 예시                    | 앱 내부 주요 연관 파일                                          | 변경 반영 형태                       |
| :-------------- | :--------------------------------------- | :-------------------------------------------------------------- | :----------------------------------- |
| **보스 결정석** | 강렬한 힘의 결정, 판매 가격, 검은 마법사 | `src/shared/data/boss_data.json`                                | `price`, `multiplier` 값 수정        |
| **보스 드롭**   | 보스 리워드, 에테르넬, 연마석            | `src/renderer/src/utils/bossDropData.ts`                        | 보스별 드롭 배열 아이템 추가/수정    |
| **심볼 스펙**   | 어센틱심볼, 벨로나 증뎀, 레벨업 비용     | `src/renderer/src/components/CharacterSpec/SymbolEquipment.tsx` | 비용 상수 배열 및 보스 매핑 갱신     |
| **유니온/레벨** | 최대 레벨, 유니온 등급, 공격대원 수      | `src/renderer/src/utils/unionInfo.ts`                           | 공격대원 계산 함수 및 등급 기준 갱신 |
| **스타포스**    | 스타포스 강화, 파괴 확률, 비용 공식      | `src/renderer/src/components/EnhanceHistory/lib/probability.ts` | 확률/비용 계산 테이블 갱신           |
| **Open API**    | 오픈 API, 스케줄러 엔드포인트 변경       | `src/renderer/src/services/nexonService.ts`                     | API URL 및 요청/응답 타입 갱신       |

---

## 6. 필터링 판정 알고리즘 인터페이스

```typescript
export type UpdateCategory =
  | 'boss_price'
  | 'boss_drop'
  | 'symbol_spec'
  | 'union_spec'
  | 'starforce'
  | 'openapi'

export interface FilterResult {
  isRelevant: boolean
  matchedCategories: Array<{
    category: UpdateCategory
    matchedKeywords: string[]
  }>
  rawNotice: {
    noticeId: number
    title: string
    date: string
    url: string
  }
}

/**
 * 공지사항 1차 필터링 함수
 * 1) Fast-drop 블랙리스트 키워드로 노이즈 제거
 * 2) 화이트리스트 키워드 매칭으로 영향받는 카테고리 추출
 */
export function filterGameUpdateNotice(
  title: string,
  bodyText: string,
  meta: { noticeId: number; date: string; url: string }
): FilterResult {
  const fullContent = `${title}\n${bodyText}`

  // 1. 블랙리스트 선별
  const hasBlacklist = FAST_DROP_KEYWORDS.some((kw) => title.includes(kw))
  const hasWhiteList = ALL_WHITELIST_KEYWORDS.some((kw) => fullContent.includes(kw))

  if (hasBlacklist && !hasWhiteList) {
    return {
      isRelevant: false,
      matchedCategories: [],
      rawNotice: meta
    }
  }

  // 2. 카테고리별 매칭
  const matchedCategories: FilterResult['matchedCategories'] = []
  for (const [cat, keywords] of Object.entries(WHITELIST_BY_CATEGORY)) {
    const hits = keywords.filter((kw) => fullContent.includes(kw))
    if (hits.length > 0) {
      matchedCategories.push({
        category: cat as UpdateCategory,
        matchedKeywords: hits
      })
    }
  }

  return {
    isRelevant: matchedCategories.length > 0,
    matchedCategories,
    rawNotice: meta
  }
}
```

---

## 7. 2차 Diff 명세서 파일 포맷 (`game-update-diff.json`)

1차 필터링을 통과한 공지는 2차 정규식/테이블 파서에 의해 아래와 같은 구조화된 JSON 파일로 저장되어 패치 적용기로 전달됩니다.

```json
{
  "noticeId": 18274,
  "noticeTitle": "[업데이트] 2026년 10월 패치 안내",
  "noticeDate": "2026-10-01",
  "noticeUrl": "https://maplestory.nexon.com/News/Notice/...",
  "generatedAt": "2026-10-03T00:00:00.000Z",
  "matchedCategories": ["boss_price", "symbol_spec"],
  "changes": [
    {
      "category": "boss_price",
      "action": "update",
      "target": { "name": "검은 마법사", "difficulty": "익스트림" },
      "currentValue": 8740000000,
      "newValue": 5680000000,
      "reason": "결정석 판매 가격 조정"
    },
    {
      "category": "boss_price",
      "action": "update",
      "target": { "name": "검은 마법사", "difficulty": "하드" },
      "currentValue": 665000000,
      "newValue": 465000000,
      "reason": "결정석 판매 가격 조정"
    }
  ]
}
```

---

## 8. DiffSpecExporter 서비스 및 CLI 사용법

### 8.1 서비스 API (`src/main/lib/diffSpecExporter.ts`)

- `saveDiffSpecToFile(spec, options)`: 단일 DiffSpec을 `game-update-diff-{noticeId}.json` 형식으로 지정 디렉터리에 저장
- `saveDiffSpecsBatch(specs, options)`: 다중 DiffSpec 일괄 저장 및 `--combine` 합본 파일 생성 지원
- `exportDiffSpecWithDialog(spec, window)`: Electron `dialog.showSaveDialog`를 통한 저장 위치 선택 및 내보내기
- `loadDiffSpecFromFile(filePath)`: 저장된 JSON 파일을 읽어 스키마 유효성 검증(`validateDiffSpec`) 후 객체로 복원

### 8.2 CLI 도구 (`scripts/export-diff-spec.mjs`, `npm run export:diff`)

터미널에서 손쉽게 공지를 수집하고 diff 명세서 파일로 내보낼 수 있는 명령어를 제공합니다.

```bash
# 기본 실행 (최신 공지 10개 조회 및 updates/diffs/ 폴더에 저장)
npm run export:diff

# 특정 공지 ID만 정밀 분석
npm run export:diff -- --notice-id 18274

# 특정 일자 이후 공지만 수집하고 합본 파일도 생성
npm run export:diff -- --since-date 2026-10-01 --combine

# 파일 저장 없이 터미널에 변경점만 확인
npm run export:diff -- --dry-run

# API 키 없이 샘플 공지로 동작 테스트
npm run export:diff -- --sample
```

---

## 9. 자동 패치 적용기 (PatchApplier)

### 9.1 서비스 API (`src/main/lib/patchApplier.ts`)

- `applyDiffSpec(spec, options)`: 변경 명세서를 `src/shared/data/boss_data.json`에 안전하게 자동 반영
- `applyDiffSpecFile(filePath, options)`: JSON 파일 경로로부터 직접 패치 실행
- `backupBossData(targetPath, noticeId)`: 패치 전 원본 데이터 자동 백업 (`updates/backups/boss_data_backup_{id}_{timestamp}.json`)
- `rollbackPatch(backupPath, targetPath)`: 백업 파일로부터 원본 데이터 복원

### 9.2 CLI 도구 (`scripts/apply-patch.mjs`, `npm run apply:diff`)

```bash
# 기본 실행 (updates/diffs 내 가장 최근 명세서 파일 자동 탐색 및 패치 적용)
npm run apply:diff

# 특정 명세서 파일 지정 패치
npm run apply:diff -- --file ./updates/diffs/game-update-diff-99999.json

# 파일 수정 없이 시뮬레이션만 실행 (Dry-Run)
npm run apply:diff -- --dry-run

# 백업 파일로부터 boss_data.json 롤백 복원
npm run apply:diff -- --rollback ./updates/backups/boss_data_backup_99999_20261002_150000.json
```


