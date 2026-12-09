# Maple Income

메이플스토리 보스 결정 수익, 드롭 아이템, 가계부, 사냥 기록, 캐릭터 스펙을 한곳에서 관리하는 Windows 데스크톱 앱입니다.

## 다운로드

**[다운로드 및 사용 안내 페이지 →](https://th0079.github.io/maplestory-income-releases/)**

- 전체 버전 목록: [Releases](https://github.com/th0079/maplestory-income-releases/releases)
- 설치 후에는 앱 안에서 자동으로 업데이트됩니다.
- 넥슨 Open API 키가 필요합니다. ([openapi.nexon.com](https://openapi.nexon.com/)에서 발급)

<img src="docs/screenshots/dashboard.png" alt="메인 대시보드" width="720" />

## 주요 기능

- **보스 수익**: 캐릭터별 주간·월간 보스 설정, 결정 수익 자동 계산, 스케줄러 연동
- **드롭 아이템 · 파티 분배**: 드롭 보관함, 판매·분배 정산
- **가계부 · 사냥 기록**: 수입·지출 기록, 사냥 효율, 항상 위 사냥 위젯
- **캐릭터 정보**: 장비·스펙·성장 히스토리·강화 기록 조회
- **데이터**: 이 PC에만 저장, 백업 파일·자동 백업 지원

## 개발

Node.js 20 이상, npm 10 이상

```bash
npm install
npm run dev        # 개발 실행
npm run typecheck  # 타입 검사
npm run lint:app   # 린트
npm test           # 단위 테스트
```

## 문의

[mapleincome@gmail.com](mailto:mapleincome@gmail.com)

## 저작권

Data based on NEXON Open API. 메이플스토리 관련 게임 데이터 및 이미지의 저작권은 (주)넥슨코리아에 있습니다.
