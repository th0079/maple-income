import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { BookOpen, Info, Play, X } from 'lucide-react'
import { describe, expect, it } from 'vitest'
import {
  Badge,
  BossCycleBadge,
  BossCycleTag,
  Button,
  Callout,
  Checkbox,
  DifficultyBadge,
  EnhanceChip,
  FilterTabs,
  IconButton,
  ModalFooter,
  ModalHeader,
  ModalToolbar,
  ModeSwitch,
  PartyBadge,
  filterTabClassName,
  filterTabsListClassName
} from './index'

/*
 * 컴포넌트가 레시피 클래스와 접근성 속성을 제대로 붙이는지 정적 렌더링으로 확인한다.
 * (테스트 환경이 node라 DOM 대신 react-dom/server 문자열을 본다)
 */

function render(element: React.ReactElement): string {
  return renderToStaticMarkup(element)
}

/** 렌더링 결과에서 class 속성 값만 순서대로 뽑는다 */
function classAttributes(html: string): string[][] {
  return [...html.matchAll(/class="([^"]*)"/g)].map((match) =>
    match[1].split(/\s+/).filter(Boolean).sort()
  )
}

describe('Button', () => {
  it('기본은 type="button" · solid blue · md, className은 뒤에 붙는다', () => {
    const html = render(createElement(Button, { className: 'w-full' }, '저장'))
    expect(html).toContain('type="button"')
    expect(html).toContain('bg-blue-600')
    expect(html).toContain('px-3 py-2')
    expect(html).toMatch(/class="[^"]* w-full"/)
    expect(html).toContain('>저장</button>')
  })

  it('submit 타입·비활성·아이콘을 그대로 전달한다', () => {
    const html = render(
      createElement(
        Button,
        {
          type: 'submit',
          disabled: true,
          variant: 'soft',
          tone: 'indigo',
          size: 'sm',
          icon: BookOpen
        },
        '프리셋'
      )
    )
    expect(html).toContain('type="submit"')
    expect(html).toContain('disabled=""')
    expect(html).toContain('bg-indigo-100')
    // sm 버튼 아이콘 기본 크기 14px
    expect(html).toContain('width="14"')
    // 레시피용 props가 DOM 속성으로 새지 않는다
    expect(html).not.toMatch(/\s(variant|tone|size|weight)="/)
  })
})

describe('IconButton', () => {
  it('aria-label과 크기별 기본 아이콘 크기를 붙인다', () => {
    const html = render(
      createElement(IconButton, { 'aria-label': '닫기', icon: X, tone: 'muted', size: 'xs' })
    )
    expect(html).toContain('aria-label="닫기"')
    expect(html).toContain('type="button"')
    expect(html).toContain('p-1')
    expect(html).toContain('width="18"')
  })
})

describe('Badge', () => {
  it('글자만 있으면 인라인, 앞 아이콘이 있으면 정렬 클래스를 붙인다', () => {
    const plain = render(createElement(Badge, { variant: 'stat', tone: 'neutral' }, '주간 3/12'))
    expect(plain).not.toContain('inline-flex')
    const withLeading = render(
      createElement(
        Badge,
        { variant: 'tint', tone: 'blue', leading: createElement('i') },
        '3개 캐릭터'
      )
    )
    expect(withLeading).toContain('inline-flex')
    expect(withLeading).toContain('<i></i>3개 캐릭터')
  })
})

describe('도메인 뱃지', () => {
  it('도메인 뱃지도 title 등 span 속성을 그대로 전달한다', () => {
    expect(render(createElement(PartyBadge, { partySize: 2, title: '2인 파티' }))).toContain(
      'title="2인 파티"'
    )
    expect(
      render(createElement(BossCycleBadge, { cycle: 'weekly', cleared: 1, total: 12, id: 'w' }))
    ).toContain('id="w"')
    expect(render(createElement(DifficultyBadge, { difficulty: '하드', title: 'h' }))).toContain(
      'title="h"'
    )
  })

  // 글자 노드 구성이 기존 화면과 같아야 글자 렌더링이 같다(스크린샷 비교로 확인).
  // 정적 렌더링 문자열에는 노드 경계가 남지 않으므로 컴포넌트가 돌려준 자식 구성을 직접 본다
  it('PartyBadge 글자 노드: 1인은 한 노드, N인은 숫자·인 두 노드 (기존 getPartyBadge와 같음)', () => {
    const solo = PartyBadge({ partySize: 1 }) as React.ReactElement<{ children: unknown }>
    expect(solo.props.children).toBe('1인')
    const group = PartyBadge({ partySize: 3 }) as React.ReactElement<{ children: unknown }>
    const fragment = group.props.children as React.ReactElement<{ children: unknown }>
    expect(fragment.props.children).toEqual([3, '인'])
  })

  it('BossCycleBadge 글자 노드: 상태별로 기존 WeeklyScoreboard JSX와 같은 구성', () => {
    const text = (props: Parameters<typeof BossCycleBadge>[0]): unknown =>
      (BossCycleBadge(props) as React.ReactElement<{ children: unknown[] }>).props.children[1]
    expect(text({ cycle: 'weekly', cleared: 3, total: 12 })).toEqual(['주간 ', 3, '/12'])
    expect(text({ cycle: 'seasonal', cleared: 1, total: 2 })).toEqual(['시즌 ', 1, '/', 2])
    expect(text({ cycle: 'monthly', cleared: 2, total: 2 })).toEqual(['월간 ', 2, '/', 2])
    expect(text({ cycle: 'monthly', cleared: 1, total: 1, carryover: true })).toBe('월간 1/1')
    expect(text({ cycle: 'monthly', cleared: 0, total: 1 })).toBe('월간 0/1')
  })

  it('PartyBadge는 0·미지정을 1인으로, 2인 이상은 퍼플로 표시한다', () => {
    expect(render(createElement(PartyBadge, { partySize: 0 }))).toContain('bg-sky-100')
    expect(render(createElement(PartyBadge, { partySize: undefined }))).toContain('>1인</span>')
    const group = render(createElement(PartyBadge, { partySize: 3 }))
    expect(group).toContain('bg-purple-100')
    expect(group).toContain('>3인</span>')
  })

  it('BossCycleBadge 상태: 주간 점 · 시즌 불꽃 · 월간 처치/이전 주/미처치', () => {
    const weekly = render(createElement(BossCycleBadge, { cycle: 'weekly', cleared: 3, total: 12 }))
    expect(weekly).toContain('bg-blue-500')
    expect(weekly).toContain('주간 3/12')

    const seasonal = render(
      createElement(BossCycleBadge, { cycle: 'seasonal', cleared: 0, total: 2 })
    )
    expect(seasonal).toContain('lucide-flame')
    expect(seasonal).toContain('text-amber-500')

    const monthly = render(
      createElement(BossCycleBadge, { cycle: 'monthly', cleared: 2, total: 2 })
    )
    expect(monthly).toContain('bg-purple-500')

    const carryover = render(
      createElement(BossCycleBadge, { cycle: 'monthly', cleared: 1, total: 1, carryover: true })
    )
    expect(carryover).toContain('lucide-calendar')
    expect(carryover).toContain('bg-slate-500/15')

    const pending = render(
      createElement(BossCycleBadge, { cycle: 'monthly', cleared: 0, total: 1 })
    )
    expect(pending).toContain('font-medium')
    expect(pending).toContain('월간 0/1')
  })

  it('BossCycleTag·DifficultyBadge·EnhanceChip', () => {
    expect(render(createElement(BossCycleTag, { cycle: 'seasonal' }))).toContain('>시즌</span>')
    expect(render(createElement(DifficultyBadge, { difficulty: '하드' }))).toContain(
      'bg-difficulty-hard'
    )
    expect(render(createElement(DifficultyBadge, { difficulty: '루나틱' }))).toContain(
      'bg-slate-600'
    )
    expect(render(createElement(EnhanceChip, { kind: 'shining' }, '샤이닝 스타포스'))).toContain(
      '✦ 샤이닝 스타포스'
    )
  })
})

describe('FilterTabs', () => {
  const options = [
    { value: 'weekly', label: '주간' },
    { value: 'monthly', label: '월간' }
  ] as const

  it('선택 탭에 aria-pressed를 붙이고 묶음에 이름을 단다', () => {
    const html = render(
      createElement(FilterTabs<'weekly' | 'monthly'>, {
        variant: 'solid',
        options,
        value: 'monthly',
        onChange: () => {},
        'aria-label': '보스 주기'
      })
    )
    expect(html).toContain('role="group"')
    expect(html).toContain('aria-label="보스 주기"')
    expect(html).toContain('aria-pressed="false"')
    expect(html).toMatch(/aria-pressed="true"[^>]*>월간/)
  })

  // 레시피 = 예전 Common/SegmentedControl 원본은 designSystem.parity.test.ts가 확인한다
  it('raised(기본) 변형은 목록·선택 탭·나머지 탭에 레시피 클래스를 붙인다', () => {
    for (const size of ['sm', 'md'] as const) {
      const html = render(
        createElement(FilterTabs<'weekly' | 'monthly'>, {
          options,
          value: 'weekly',
          onChange: () => {},
          size
        })
      )
      const sorted = (value: string): string[] => value.split(' ').sort()
      expect(classAttributes(html)).toEqual([
        sorted(filterTabsListClassName({ size })),
        sorted(filterTabClassName({ size }, true)),
        sorted(filterTabClassName({ size }, false))
      ])
    }
  })
})

describe('모달 띠', () => {
  it('헤더·툴바·푸터가 위치별 구분선과 패딩을 갖는다', () => {
    expect(render(createElement(ModalHeader, { compact: true }))).toContain('border-b')
    expect(render(createElement(ModalHeader, {}))).toContain('py-4')
    expect(render(createElement(ModalToolbar, {}))).toContain('py-2.5')
    const footer = render(createElement(ModalFooter, { compact: true, id: 'footer' }))
    expect(footer).toContain('border-t')
    expect(footer).toContain('py-3.5')
    expect(footer).toContain('id="footer"')
  })
})

describe('블록·빛나는 버튼, 채운 아이콘 버튼', () => {
  it('fullWidth는 inline-flex 대신 부모 폭을 채우는 flex', () => {
    const [cls] = classAttributes(render(createElement(Button, { fullWidth: true }, '저장')))
    expect(cls).toEqual(expect.arrayContaining(['flex', 'w-full']))
    expect(cls).not.toContain('inline-flex')
  })

  it('glow는 그림자를 두고 hover에서 밝아진다 (앰버는 어두운 글자)', () => {
    const [cls] = classAttributes(
      render(createElement(Button, { variant: 'glow', tone: 'amber' }, '덮어쓰기'))
    )
    expect(cls).toEqual(
      expect.arrayContaining(['bg-amber-500', 'hover:bg-amber-400', 'text-slate-950', 'shadow-md'])
    )
  })

  it('IconButton solid는 텍스트 버튼과 같은 채움 색을 쓴다', () => {
    const html = render(
      createElement(IconButton, {
        variant: 'solid',
        tone: 'violet',
        size: 'lg',
        icon: Play,
        'aria-label': '시작'
      })
    )
    expect(classAttributes(html)[0]).toEqual(
      expect.arrayContaining(['bg-violet-600', 'text-white', 'h-9', 'w-9', 'rounded-xl'])
    )
  })
})

describe('FilterTabs joined', () => {
  it('테두리 안에 붙은 탭, 선택 탭만 tone으로 채운다', () => {
    const html = render(
      createElement(FilterTabs<'direct' | 'diff'>, {
        variant: 'joined',
        tone: 'purple',
        options: [
          { value: 'direct', label: '직접 입력' },
          { value: 'diff', label: '사냥 전/후 계산' }
        ],
        value: 'diff',
        onChange: () => {},
        'aria-label': '획득량 입력 방식'
      })
    )
    const [list, idle, active] = classAttributes(html)
    expect(list).toEqual(expect.arrayContaining(['overflow-hidden', 'border', 'rounded-lg']))
    expect(idle).toEqual(expect.arrayContaining(['bg-white', 'text-gray-500']))
    expect(active).toEqual(expect.arrayContaining(['bg-purple-600', 'text-white']))
    expect(html).toContain('aria-pressed="true" class="')
    expect(html).toMatch(/aria-pressed="true"[^>]*>사냥 전\/후 계산/)
  })
})

describe('Callout', () => {
  it('제목이 있으면 굵은 제목 + 옅은 본문, 보조 글자는 제목 줄 오른쪽', () => {
    const html = render(
      createElement(
        Callout,
        {
          tone: 'info',
          icon: Info,
          title: '스케줄러 자동 연동 중',
          aside: '안내',
          className: 'mb-3'
        },
        '본문'
      )
    )
    expect(html).toContain('role="note"')
    expect(html).toContain('<p class="font-semibold">스케줄러 자동 연동 중</p>')
    expect(html).toContain('안내</span>')
    expect(html).toMatch(/class="mt-0\.5 text-blue-700\/80[^"]*">본문/)
    expect(classAttributes(html)[0]).toEqual(
      expect.arrayContaining(['mb-3', 'rounded-xl', 'p-3', 'border-blue-200'])
    )
  })

  it('제목이 없으면 children을 그대로, sm은 작은 곡률·패딩', () => {
    const html = render(createElement(Callout, { tone: 'warning', size: 'sm' }, '주의'))
    expect(html).not.toContain('font-semibold')
    expect(html).not.toContain('<svg')
    expect(classAttributes(html)[0]).toEqual(
      expect.arrayContaining(['rounded-lg', 'p-2.5', 'border-amber-300'])
    )
  })
})

describe('ModeSwitch', () => {
  it('role="switch" · aria-checked가 자동 모드를 나타내고, 켜진 칸 글자를 강조한다', () => {
    const auto = render(createElement(ModeSwitch, { auto: true, onToggle: () => {} }))
    expect(auto).toContain('role="switch"')
    expect(auto).toContain('aria-checked="true"')
    expect(auto).toContain('type="button"')
    expect(auto).toContain('left-[calc(50%+1px)]')
    expect(auto).toMatch(/text-white[^"]*"><svg/)

    const manual = render(
      createElement(ModeSwitch, { auto: false, onToggle: () => {}, size: 'sm', disabled: true })
    )
    expect(manual).toContain('aria-checked="false"')
    expect(manual).toContain('disabled=""')
    expect(manual).toContain('w-12')
    expect(manual).toMatch(/text-gray-900[^"]*">수동/)
  })
})

describe('Checkbox', () => {
  it('체크 상태에 따라 파란색 배경과 Check 아이콘이 렌더링되고, 라벨을 전달할 수 있다', () => {
    const checked = render(
      createElement(Checkbox, { checked: true, onChange: () => {}, label: '시세 동기화' })
    )
    expect(checked).toContain('type="checkbox"')
    expect(checked).toContain('checked=""')
    expect(checked).toContain('bg-blue-600')
    expect(checked).toContain('시세 동기화')

    const unchecked = render(
      createElement(Checkbox, { checked: false, onChange: () => {}, disabled: true })
    )
    expect(unchecked).not.toContain('checked=""')
    expect(unchecked).toContain('disabled=""')
    expect(unchecked).toContain('border-gray-300')
  })
})
