import React, { useEffect, useRef, useState } from 'react'
import { formatMeso } from '../../utils/incomeCalculator'
import type { LedgerCategory } from '@shared/types'
import { easeInOutCubic, interpolateFrame, type TweenFrame } from './donutTween'

export interface DonutSliceData {
  name: string
  value: number
  color: string
}

interface Cylinder3DDonutChartProps {
  data: DonutSliceData[]
  total: number
  type: 'income' | 'expense'
  onSelectCategory?: (category: LedgerCategory) => void
  selectedCategory?: LedgerCategory | null
}

function shadeColor(color: string, percent: number): string {
  // 테마 변수(var(--color-…)) 같은 hex가 아닌 색은 브라우저가 섞어 어둡게(밝게) 한다
  if (!color.startsWith('#') || color.length < 7) {
    if (percent === 0) return color
    const base = percent < 0 ? 'black' : 'white'
    return `color-mix(in oklab, ${color} ${100 - Math.abs(percent)}%, ${base})`
  }
  let R = parseInt(color.substring(1, 3), 16)
  let G = parseInt(color.substring(3, 5), 16)
  let B = parseInt(color.substring(5, 7), 16)

  R = Math.round((R * (100 + percent)) / 100)
  G = Math.round((G * (100 + percent)) / 100)
  B = Math.round((B * (100 + percent)) / 100)

  R = Math.min(255, Math.max(0, R))
  G = Math.min(255, Math.max(0, G))
  B = Math.min(255, Math.max(0, B))

  const rHex = R.toString(16).padStart(2, '0')
  const gHex = G.toString(16).padStart(2, '0')
  const bHex = B.toString(16).padStart(2, '0')

  return `#${rHex}${gHex}${bHex}`
}

interface ComputedSlice {
  name: string
  value: number
  color: string
  sideColor: string
  innerSideColor: string
  start: number
  end: number
  percent: number
}

function buildSlices(validData: DonutSliceData[], safeTotal: number): ComputedSlice[] {
  let currentAngle = -Math.PI / 2 // 12시 방향에서 시작
  return validData.map((d) => {
    const angleSpan = safeTotal > 0 ? (d.value / safeTotal) * 2 * Math.PI : 0
    const start = currentAngle
    const end = currentAngle + angleSpan
    currentAngle = end

    return {
      name: d.name,
      value: d.value,
      color: d.color,
      // 옆면 기본 음영(가장 밝은 쪽 근처) — 많이 섞으면(-30·-45) 색이 탁해 도넛이 무겁게 보였다.
      // 벽은 이 색을 가운데 두고 양 끝으로 어두워지는 그라데이션으로 칠한다
      sideColor: shadeColor(d.color, -18),
      innerSideColor: shadeColor(d.color, -30),
      start,
      end,
      percent: safeTotal > 0 ? Math.round((d.value / safeTotal) * 100) : 0
    }
  })
}

/** 월을 바꿀 때 도넛이 이전 비율에서 새 비율로 움직이는 시간 */
const TWEEN_MS = 450

/**
 * 조각 값을 이전 프레임에서 목표로 보간한 그리기용 프레임.
 * signature(목표 내용)가 바뀔 때만 새로 움직이고, 움직이는 중에 바뀌면 지금 모양에서 이어서 움직인다.
 * 시스템의 '동작 줄이기' 설정이 켜져 있으면 바로 바꾼다.
 */
function useTweenedFrame(target: TweenFrame, signature: string): TweenFrame {
  const [frame, setFrame] = useState<TweenFrame>(target)
  const frameRef = useRef(frame)
  const targetRef = useRef(target)
  const appliedSignatureRef = useRef(signature)

  useEffect(() => {
    frameRef.current = frame
  }, [frame])
  useEffect(() => {
    targetRef.current = target
  })

  useEffect(() => {
    if (appliedSignatureRef.current === signature) return
    appliedSignatureRef.current = signature
    const from = frameRef.current
    const to = targetRef.current
    const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    let raf = 0
    const startedAt = performance.now()
    const tick = (now: number): void => {
      const t = reduceMotion ? 1 : Math.min(1, (now - startedAt) / TWEEN_MS)
      setFrame(interpolateFrame(from, to, easeInOutCubic(t)))
      if (t < 1) raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [signature])

  return frame
}

export default function Cylinder3DDonutChart({
  data,
  total,
  type,
  onSelectCategory,
  selectedCategory
}: Cylinder3DDonutChartProps): React.JSX.Element {
  const [hoveredName, setHoveredName] = useState<string | null>(null)

  // 3D 타원 파라미터 (55도 기울기 원통). 가운데 글씨가 들어갈 구멍을 넉넉히 둔다
  const cx = 180
  const cy = 100
  const rx = 150
  const ry = 76
  const irx = 100
  const iry = 51
  const depth = 24 // 원통 높이 두께
  // 구멍 위쪽은 안쪽 벽(depth)에 가려지므로, 보이는 구멍 바닥의 가운데에 글씨를 둔다
  const textCenterY = depth / 2

  // 유효한 슬라이스만 필터링
  const validData = data.filter((d) => d.value > 0)
  const safeTotal = total > 0 ? total : validData.reduce((sum, d) => sum + d.value, 0)

  // 각 슬라이스의 각도 계산 (순수 헬퍼 함수 호출). 가운데 글씨는 목표 값(slices)을 쓴다
  const slices = React.useMemo(() => buildSlices(validData, safeTotal), [validData, safeTotal])

  // 그리기는 전환 애니메이션 중인 프레임(drawSlices)으로 한다. 부모가 매번 새 배열을 넘기므로 내용으로 비교한다
  const signature = JSON.stringify([safeTotal, validData.map((d) => [d.name, d.value, d.color])])
  const drawFrame = useTweenedFrame({ data: validData, total: safeTotal }, signature)
  const drawSlices = React.useMemo(
    () =>
      buildSlices(
        drawFrame.data.filter((d) => d.value > 0),
        drawFrame.total
      ),
    [drawFrame]
  )

  // 활성화된 정보 (호버된 항목 우선, 없으면 선택된 항목)
  const activeSlice =
    slices.find((s) => s.name === hoveredName) || slices.find((s) => s.name === selectedCategory)

  // 고른 카테고리가 이 도넛에 있으면 그 조각(과 올린 조각)만 또렷하게, 나머지는 옅게
  const hasSelection = slices.some((s) => s.name === selectedCategory)
  /** 조각 투명도 — 윗면(top)은 옆면보다 조금 덜 옅게 */
  function sliceOpacity(name: string, part: 'top' | 'side'): number {
    const focused = name === hoveredName || name === selectedCategory
    if (hasSelection) return focused ? 1 : part === 'top' ? 0.3 : 0.25
    if (hoveredName && name !== hoveredName) return part === 'top' ? 0.75 : 0.65
    return 1
  }

  // 상단면 도넛 패스 생성 (360도 전체일 경우 2개 반원으로 분할)
  function createTopPath(start: number, end: number): string {
    const span = end - start
    if (span >= 2 * Math.PI - 0.001) {
      // 360도 전체 도넛 (두 반원으로 매끄럽게 연결)
      const mid = start + Math.PI
      const p1 = createTopPath(start, mid)
      const p2 = createTopPath(mid, end)
      return `${p1} ${p2}`
    }

    const x1 = cx + rx * Math.cos(start)
    const y1 = cy + ry * Math.sin(start)
    const x2 = cx + rx * Math.cos(end)
    const y2 = cy + ry * Math.sin(end)

    const ix1 = cx + irx * Math.cos(start)
    const iy1 = cy + iry * Math.sin(start)
    const ix2 = cx + irx * Math.cos(end)
    const iy2 = cy + iry * Math.sin(end)

    const largeArc = span > Math.PI ? 1 : 0

    return `
      M ${x1} ${y1}
      A ${rx} ${ry} 0 ${largeArc} 1 ${x2} ${y2}
      L ${ix2} ${iy2}
      A ${irx} ${iry} 0 ${largeArc} 0 ${ix1} ${iy1}
      Z
    `
  }

  // 외측 벽 패스 생성 (남쪽 0 ~ π 구간에 걸치는 부분만)
  function createOuterWallPath(start: number, end: number): string | null {
    // 0 ~ 2π 범위로 정규화된 윈도우에서 sin(θ) > 0 구간 (0 ~ π) 교집합 계산
    // 시작 각도를 0 ~ 2π 사이로 보정
    const twoPi = 2 * Math.PI
    const s = ((start % twoPi) + twoPi) % twoPi
    const e = s + (end - start)

    const wallSegments: { s: number; e: number }[] = []

    // 첫 번째 주기 [0, π] 교집합
    const s1 = Math.max(s, 0)
    const e1 = Math.min(e, Math.PI)
    if (s1 < e1) wallSegments.push({ s: s1, e: e1 })

    // 두 번째 주기 [2π, 3π] 교집합 (한 바퀴 도는 경우)
    const s2 = Math.max(s, twoPi)
    const e2 = Math.min(e, twoPi + Math.PI)
    if (s2 < e2) wallSegments.push({ s: s2 - twoPi, e: e2 - twoPi })

    if (wallSegments.length === 0) return null

    return wallSegments
      .map(({ s: ws, e: we }) => {
        const x1 = cx + rx * Math.cos(ws)
        const y1 = cy + ry * Math.sin(ws)
        const x2 = cx + rx * Math.cos(we)
        const y2 = cy + ry * Math.sin(we)
        const largeArc = we - ws > Math.PI ? 1 : 0

        return `
          M ${x1} ${y1}
          A ${rx} ${ry} 0 ${largeArc} 1 ${x2} ${y2}
          L ${x2} ${y2 + depth}
          A ${rx} ${ry} 0 ${largeArc} 0 ${x1} ${y1 + depth}
          Z
        `
      })
      .join(' ')
  }

  // 내측 벽 패스 생성 (북쪽 π ~ 2π 구간에 걸치는 부분)
  function createInnerWallPath(start: number, end: number): string | null {
    const twoPi = 2 * Math.PI
    const s = ((start % twoPi) + twoPi) % twoPi
    const e = s + (end - start)

    const wallSegments: { s: number; e: number }[] = []

    const s1 = Math.max(s, Math.PI)
    const e1 = Math.min(e, twoPi)
    if (s1 < e1) wallSegments.push({ s: s1, e: e1 })

    const s2 = Math.max(s, twoPi + Math.PI)
    const e2 = Math.min(e, twoPi * 2)
    if (s2 < e2) wallSegments.push({ s: s2 - twoPi, e: e2 - twoPi })

    if (wallSegments.length === 0) return null

    return wallSegments
      .map(({ s: ws, e: we }) => {
        const ix1 = cx + irx * Math.cos(ws)
        const iy1 = cy + iry * Math.sin(ws)
        const ix2 = cx + irx * Math.cos(we)
        const iy2 = cy + iry * Math.sin(we)
        const largeArc = we - ws > Math.PI ? 1 : 0

        return `
          M ${ix1} ${iy1}
          A ${irx} ${iry} 0 ${largeArc} 1 ${ix2} ${iy2}
          L ${ix2} ${iy2 + depth}
          A ${irx} ${iry} 0 ${largeArc} 0 ${ix1} ${iy1 + depth}
          Z
        `
      })
      .join(' ')
  }

  // 조각 path에는 hover용 transform·opacity·filter만 CSS로 전환한다. transition-all이면 월을 바꿀 때
  // path 모양(d)까지 CSS로 전환돼 윗면·바깥 벽·안쪽 벽이 서로 다르게 변형되며 찢어지듯 보인다.
  // 월 전환 애니메이션은 useTweenedFrame이 조각 값을 보간해 세 면을 같은 각도로 다시 그린다
  return (
    <div className="relative flex flex-col items-center justify-center select-none py-1">
      <svg
        viewBox="0 0 360 222"
        className="w-full max-w-[380px] h-auto overflow-visible filter drop-shadow-md"
      >
        <defs>
          {/* 바닥 그림자 블러 필터 */}
          <filter id={`donut-shadow-${type}`} x="-20%" y="-20%" width="140%" height="160%">
            <feGaussianBlur in="SourceAlpha" stdDeviation="6" />
            <feOffset dx="0" dy="10" result="offsetblur" />
            <feComponentTransfer>
              <feFuncA type="linear" slope="0.3" />
            </feComponentTransfer>
            <feMerge>
              <feMergeNode />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>

          {/* 조명: 왼쪽 위에서 비추는 한 개의 빛 — 조각마다 따로 칠하지 않고 도넛 전체 좌표(userSpaceOnUse)로 잡아
              조각이 이어져 하나의 입체로 보이게 한다 (조각을 올려도 좌표가 같이 움직인다) */}
          {drawSlices.map((slice, idx) => (
            <React.Fragment key={`grad-${idx}`}>
              {/* 윗면: 왼쪽 위가 밝고 오른쪽 아래로 갈수록 어두운 둥근 빛 */}
              <radialGradient
                id={`top-grad-${type}-${idx}`}
                gradientUnits="userSpaceOnUse"
                cx={cx - rx * 0.3}
                cy={cy - ry * 0.7}
                r={rx * 1.25}
              >
                <stop offset="0%" stopColor={shadeColor(slice.color, 18)} />
                <stop offset="45%" stopColor={slice.color} />
                <stop offset="100%" stopColor={shadeColor(slice.color, -14)} />
              </radialGradient>
              {/* 바깥 벽: 둥근 원통이라 양 끝으로 갈수록 어둡고, 빛이 드는 왼쪽 앞이 가장 밝다 */}
              <linearGradient
                id={`outer-grad-${type}-${idx}`}
                gradientUnits="userSpaceOnUse"
                x1={cx - rx}
                y1={0}
                x2={cx + rx}
                y2={0}
              >
                <stop offset="0%" stopColor={shadeColor(slice.color, -42)} />
                <stop offset="30%" stopColor={slice.sideColor} />
                <stop offset="45%" stopColor={shadeColor(slice.color, -8)} />
                <stop offset="75%" stopColor={shadeColor(slice.color, -22)} />
                <stop offset="100%" stopColor={shadeColor(slice.color, -42)} />
              </linearGradient>
              {/* 안쪽 벽: 구멍 안쪽이라 가운데(깊은 곳)가 가장 어둡다 */}
              <linearGradient
                id={`inner-grad-${type}-${idx}`}
                gradientUnits="userSpaceOnUse"
                x1={cx - irx}
                y1={0}
                x2={cx + irx}
                y2={0}
              >
                <stop offset="0%" stopColor={shadeColor(slice.color, -20)} />
                <stop offset="50%" stopColor={slice.innerSideColor} />
                <stop offset="100%" stopColor={shadeColor(slice.color, -24)} />
              </linearGradient>
            </React.Fragment>
          ))}
        </defs>

        {/* 1. 바닥 앰비언트 그림자 (바닥 타원) */}
        <ellipse
          cx={cx}
          cy={cy + depth + 4}
          rx={rx + 4}
          ry={ry + 2}
          fill="rgba(0, 0, 0, 0.15)"
          className="dark:fill-black/30"
          style={{ filter: 'blur(6px)' }}
        />

        {/* 1-1. 구멍 바닥 (바닥 그림자가 비쳐 탁해지지 않도록 옅은 색으로 채움) */}
        <ellipse cx={cx} cy={cy} rx={irx} ry={iry} className="fill-gray-100 dark:fill-gray-900" />

        {/* 2. 내측 벽 (안쪽 구멍 실린더 곡면) */}
        {drawSlices.map((slice, idx) => {
          const innerWallPath = createInnerWallPath(slice.start, slice.end)
          if (!innerWallPath) return null
          const isHovered = hoveredName === slice.name
          const isSelected = selectedCategory === slice.name

          return (
            <path
              key={`inner-${slice.name}`}
              d={innerWallPath}
              fill={`url(#inner-grad-${type}-${idx})`}
              className="transition-[transform,opacity,filter] duration-200 cursor-pointer"
              style={{
                transform: isHovered || isSelected ? 'translateY(-3px)' : 'none',
                opacity: sliceOpacity(slice.name, 'side')
              }}
              onMouseEnter={() => setHoveredName(slice.name)}
              onMouseLeave={() => setHoveredName(null)}
              onClick={() => onSelectCategory?.(slice.name as LedgerCategory)}
            />
          )
        })}

        {/* 3. 외측 벽 (앞쪽 원통 두께 실린더 곡면) */}
        {drawSlices.map((slice, idx) => {
          const outerWallPath = createOuterWallPath(slice.start, slice.end)
          if (!outerWallPath) return null
          const isHovered = hoveredName === slice.name
          const isSelected = selectedCategory === slice.name

          return (
            <path
              key={`outer-${slice.name}`}
              d={outerWallPath}
              fill={`url(#outer-grad-${type}-${idx})`}
              className="transition-[transform,opacity,filter] duration-200 cursor-pointer"
              style={{
                transform: isHovered || isSelected ? 'translateY(-3px)' : 'none',
                opacity: sliceOpacity(slice.name, 'side')
              }}
              onMouseEnter={() => setHoveredName(slice.name)}
              onMouseLeave={() => setHoveredName(null)}
              onClick={() => onSelectCategory?.(slice.name as LedgerCategory)}
            />
          )
        })}

        {/* 4. 상단면 도넛 슬라이스 (원통 상단 뚜껑) */}
        {drawSlices.map((slice, idx) => {
          const topPath = createTopPath(slice.start, slice.end)
          const isHovered = hoveredName === slice.name
          const isSelected = selectedCategory === slice.name

          return (
            <path
              key={`top-${slice.name}`}
              d={topPath}
              fill={`url(#top-grad-${type}-${idx})`}
              stroke="rgba(255, 255, 255, 0.4)"
              strokeWidth="0.75"
              className="transition-[transform,opacity,filter] duration-200 cursor-pointer"
              style={{
                transform: isHovered || isSelected ? 'translateY(-3px)' : 'none',
                opacity: sliceOpacity(slice.name, 'top'),
                filter: isHovered || isSelected ? 'brightness(1.1)' : 'none'
              }}
              onMouseEnter={() => setHoveredName(slice.name)}
              onMouseLeave={() => setHoveredName(null)}
              onClick={() => onSelectCategory?.(slice.name as LedgerCategory)}
            />
          )
        })}

        {/* 5. 중앙 구멍 센터 텍스트 (타원 내부 공간) */}
        {/* 구멍 바닥색 테두리(할로)를 둘러 조각 색 위에서도 글씨가 또렷하게 보이게 한다 */}
        <g
          transform={`translate(${cx}, ${cy + textCenterY})`}
          className="pointer-events-none text-center select-none stroke-gray-100 dark:stroke-gray-900"
          strokeWidth={4}
          strokeLinejoin="round"
          style={{ paintOrder: 'stroke' }}
        >
          {activeSlice ? (
            <>
              <text
                y="-12"
                textAnchor="middle"
                className="fill-gray-800 dark:fill-gray-100 font-bold text-[15px]"
              >
                {activeSlice.name}
              </text>
              <text
                y="8"
                textAnchor="middle"
                className={`font-black text-[17px] tabular-nums ${
                  type === 'income'
                    ? 'fill-emerald-600 dark:fill-emerald-400'
                    : 'fill-rose-600 dark:fill-rose-400'
                }`}
              >
                {formatMeso(activeSlice.value)}
              </text>
              <text
                y="25"
                textAnchor="middle"
                className="fill-gray-500 dark:fill-gray-300 font-bold text-[12px] tabular-nums"
              >
                {activeSlice.percent}%
              </text>
            </>
          ) : (
            <>
              <text
                y="-6"
                textAnchor="middle"
                className="fill-gray-500 dark:fill-gray-300 font-semibold text-[13px]"
              >
                {type === 'income' ? '총 수입' : '총 지출'}
              </text>
              <text
                y="15"
                textAnchor="middle"
                className={`font-black text-[18px] tabular-nums ${
                  type === 'income'
                    ? 'fill-emerald-600 dark:fill-emerald-400'
                    : 'fill-rose-600 dark:fill-rose-400'
                }`}
              >
                {formatMeso(safeTotal)}
              </text>
            </>
          )}
        </g>
      </svg>
    </div>
  )
}
