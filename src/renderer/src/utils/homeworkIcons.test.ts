import { describe, expect, it } from 'vitest'
import { homeworkGroup, homeworkLabel } from './homework'
import { homeworkIcon, symbolIcon } from './homeworkIcons'
import { SYMBOL_CATALOG } from './symbolUpgradeCost'

/** 실제 스케줄러 응답(2026-10-28)의 일일·주간 숙제 이름 전부 */
const REAL_NAMES: [name: string, isQuest: boolean][] = [
  ['몬스터파크', false],
  ...[
    '소멸의 여로 조사',
    '츄츄 아일랜드 최고의 요리',
    '레헬른의 평온한 밤',
    '아르카나의 평온한 바람',
    '모라스의 안정을 위해',
    '에스페라 연구 명령',
    '문브릿지 조사',
    '고통의 미궁 조사',
    '리멘 조사',
    '세르니움 조사',
    '호텔 아르크스 주변 청소',
    '오디움 일대 탐사',
    '도원경 오염 정화',
    '아르테리아 잔당 처치',
    '카르시온 복구 지원',
    '탈라하트 고대신의 힘 조사',
    '기어드락 크로노스의 잔재 수집'
  ].map((name): [string, boolean] => [`[일일 퀘스트] ${name}`, true]),
  ['에픽 던전 : 하이마운틴', false],
  ['에픽 던전 : 앵글러 컴퍼니', false],
  ['에픽 던전 : 악몽선경', false],
  ['에픽 던전 : 아우룸 레기스', false],
  ['[메이플 유니온] 주간 드래곤 퇴치', true],
  ['[메이플 유니온] PC방 주간 드래곤 퇴치', true],
  ['[몬스터파크] 익스트림 몬스터파커에 도전해보겠나?', true],
  ['에르다 스펙트럼', false],
  ['배고픈 무토', false],
  ['미드나잇 체이서', false],
  ['스피릿 세이비어', false],
  ['엔하임 디펜스', false],
  ['프로텍트 에스페라', false],
  ['[주간 퀘스트] 성실한 조사에 대한 보답', true],
  ['[주간 퀘스트] 크리티아스 주간 임무', true],
  ['[주간 퀘스트] 타락한 세계수 주간 임무', true],
  ['[주간 퀘스트] 타락한 세계수 정화에 대한 보답', true],
  ['[주간 퀘스트] 헤이븐 주간 임무', true],
  ['[주간 퀘스트] 꾸준한 의뢰에 대한 보답', true],
  ['무릉도장', false],
  ['[길드] 주간 미션 포인트', false],
  ['[길드] 지하 수로', false],
  ['[길드] 플래그 레이스', false]
]

const iconOf = (name: string, isQuest: boolean): string | null =>
  homeworkIcon({ name, label: homeworkLabel(name), group: homeworkGroup(name, isQuest) })

describe('숙제 그림', () => {
  it('실제 응답의 숙제 41개 모두 그림이 있다', () => {
    expect(REAL_NAMES).toHaveLength(41)
    const missing = REAL_NAMES.filter(([name, isQuest]) => !iconOf(name, isQuest))
    expect(missing).toEqual([])
  })

  it('일일 퀘스트는 지역 심볼, 모르는 숙제는 그림이 없다', () => {
    expect(iconOf('[일일 퀘스트] 세르니움 조사', true)).toContain('symbol-cernium')
    expect(iconOf('[일일 퀘스트] 리멘 조사', true)).toContain('symbol-arcane')
    expect(iconOf('[일일 퀘스트] 울티마 폴리스 에르다 포착', true)).toContain('symbol-ultima-polis')
    expect(iconOf('[일일 퀘스트] 새 지역 조사', true)).toBeNull()
    expect(iconOf('새 콘텐츠', false)).toBeNull()
  })

  it('심볼 빠른 등록 카탈로그 14종 모두 심볼 이미지를 찾고 모르는 이름은 null을 반환한다', () => {
    expect(SYMBOL_CATALOG).toHaveLength(14)
    for (const item of SYMBOL_CATALOG) {
      expect(symbolIcon(item.name), item.name).not.toBeNull()
    }
    expect(symbolIcon('소멸의 여로')).toContain('symbol-vanishing-journey')
    expect(symbolIcon('그랜드 어센틱심볼 : 기어드락')).toContain('symbol-geardrock')
    expect(symbolIcon('프라임 어센틱심볼 : 울티마 폴리스')).toContain('symbol-ultima-polis')
    expect(symbolIcon('알 수 없는 심볼')).toBeNull()
  })
})
