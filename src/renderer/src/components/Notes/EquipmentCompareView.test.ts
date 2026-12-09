import '../../test/fakeWindow'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import type { EquipItem, EquipmentNoteSnapshot } from '@shared/types'
import EquipmentCompareView from './EquipmentCompareView'
import { snapshotOptionLabel } from '../../utils/equipmentCompare'

const item = (slot: string, name: string, starforce: string): EquipItem =>
  ({
    item_equipment_slot: slot,
    item_name: name,
    item_icon: '',
    starforce,
    potential_option_grade: null,
    additional_potential_option_grade: null,
    scroll_upgrade: '0'
  }) as unknown as EquipItem

const snap = (id: string, name: string, items: EquipItem[]): EquipmentNoteSnapshot => ({
  id,
  characterId: 'c1',
  characterName: '테스트',
  name,
  presetNo: 1,
  snapshotDate: '2026-12-01',
  items,
  title: null,
  itemMemos: {},
  createdAt: '2026-12-01T00:00:00.000Z',
  updatedAt: '2026-12-01T00:00:00.000Z',
  refreshedAt: '2026-12-01T00:00:00.000Z'
})

const render = (baseId: string, targetId: string): string =>
  renderToStaticMarkup(
    createElement(EquipmentCompareView, {
      snapshots: [
        snap('b', '보스 세팅', [
          item('모자', '에테르넬 나이트헬름', '22'),
          item('무기', '제네시스', '22')
        ]),
        snap('a', '사냥 세팅', [
          item('모자', '에테르넬 나이트헬름', '17'),
          item('무기', '제네시스', '22')
        ])
      ],
      baseId,
      targetId,
      onChangePair: () => {},
      onClose: () => {}
    })
  )

describe('착용 장비 메모 세팅 비교', () => {
  it('처음에는 바뀐 장비만 보여 주고 요약에 스타포스 차이를 적는다', () => {
    const html = render('a', 'b')
    expect(html).toContain('data-equipment-compare')
    expect(html).toContain('바뀐 장비 1')
    expect(html).toContain('스타포스 17→22')
    // 같은 무기는 바뀐 장비 보기에서 빠진다
    expect(html).not.toContain('제네시스')
    expect(html).toMatch(/스타포스<\/span>39성.*?44성.*?\(\+5\)/)
  })

  it('비교 전·후 세팅은 서로 같은 세팅을 고를 수 없다', () => {
    const html = render('a', 'b')
    expect(html).toMatch(/<option value="b" disabled="">보스 세팅 \(P1\) · 2026-12-01<\/option>/)
    expect(html).toMatch(/<option value="a" disabled="">사냥 세팅 \(P1\) · 2026-12-01<\/option>/)
  })

  it('칭호가 바뀌면 칭호 줄을 보여 주고 빈 쪽은 없음', () => {
    const html = renderToStaticMarkup(
      createElement(EquipmentCompareView, {
        snapshots: [
          {
            ...snap('b', '보스 세팅', []),
            title: {
              title_name: '검은 마법사를 물리친',
              title_icon: null,
              title_description: null,
              date_expire: null,
              date_option_expire: null
            }
          },
          snap('a', '사냥 세팅', [])
        ],
        baseId: 'a',
        targetId: 'b',
        onChangePair: () => {},
        onClose: () => {}
      })
    )
    expect(html).toContain('바뀐 장비 1')
    expect(html).toContain('검은 마법사를 물리친')
    expect(html).toMatch(/>칭호<\/span>.*?>없음<\/span>/)
    expect(html).toContain('칭호 착용')
  })

  it('이름에 기준 날짜가 있으면 선택 칸에 날짜를 또 붙이지 않는다', () => {
    expect(snapshotOptionLabel(snap('x', '2026-12-01 세팅', []))).toBe('2026-12-01 세팅 (P1)')
    expect(snapshotOptionLabel(snap('y', '보스 세팅', []))).toBe('보스 세팅 (P1) · 2026-12-01')
  })

  it('익셉셔널 강화한 장비는 이름 옆에 EX, 바뀐 점에 익셉셔널 뱃지', () => {
    const plain = item('모자', '에테르넬 나이트헬름', '22')
    const ex = {
      ...plain,
      item_exceptional_option: { str: '15', exceptional_upgrade: 1 }
    } as unknown as EquipItem
    const html = renderToStaticMarkup(
      createElement(EquipmentCompareView, {
        snapshots: [snap('b', '보스 세팅', [ex]), snap('a', '사냥 세팅', [plain])],
        baseId: 'a',
        targetId: 'b',
        onChangePair: () => {},
        onClose: () => {}
      })
    )
    expect(html.match(/data-ex-badge/g)).toHaveLength(1)
    expect(html).toMatch(/data-change-badge="exceptional"[^>]*>익셉셔널</)
  })

  it('윗잠·에디 등급 글자와 소울 잠재 불꽃을 장비 이름 옆에 단다', () => {
    const weapon = {
      ...item('무기', '제네시스', '22'),
      potential_option_grade: '레전드리',
      additional_potential_option_grade: '유니크',
      soul_potential_grade: '에픽',
      soul_potential_amplified_grade: 2
    } as unknown as EquipItem
    const html = renderToStaticMarkup(
      createElement(EquipmentCompareView, {
        snapshots: [snap('b', '보스 세팅', [weapon]), snap('a', '사냥 세팅', [])],
        baseId: 'a',
        targetId: 'b',
        onChangePair: () => {},
        onClose: () => {}
      })
    )
    expect(html).toMatch(/data-grade-badge="potential" title="잠재능력 레전드리"[^>]*>L</)
    expect(html).toMatch(/data-grade-badge="additional" title="에디셔널 잠재능력 유니크"[^>]*>U</)
    expect(html).toMatch(
      /data-grade-badge="soul" title="소울 잠재능력 에픽 증폭 2단계"[^>]*><svg[^>]*lucide-flame.*?<\/svg>2<\/span>/
    )
  })

  it('없는 세팅 id면 아무것도 그리지 않는다', () => {
    expect(render('gone', 'b')).toBe('')
  })
})
