import React, { useId } from 'react'
import type { TownDefinition } from '@shared/attendance'
import type { Terrain } from './petTerrain'
import {
  AlchemyLab,
  AquariumFloaters,
  AquariumVista,
  AriantVista,
  BlazingSun,
  CitySkyline,
  Clouds,
  CloudSea,
  DesertPalace,
  ElliniaVista,
  ElNathVista,
  FlyingWyverns,
  GiantDragonEgg,
  GiantTree,
  GroundPattern,
  HeatHaze,
  HenesysVista,
  KarstPeaks,
  KerningTower,
  LeafreTreeHouse,
  LeafreVista,
  LightRays,
  LudibriumVista,
  MagatiaVista,
  MushroomHall,
  OrbisTower,
  OrbisVista,
  Pagoda,
  PerionVista,
  ShellCastle,
  SnowLodge,
  TempleOfTimeVista,
  TimeTemple,
  TotemGate,
  ToyCastle,
  Weather,
  type GroundKind,
  type Scene
} from './petScenery'

/**
 * 레벨에 따라 바뀌는 그래프 지면 그림 — 메이플월드 마을
 * (헤네시스 · 페리온 · 커닝시티 · 엘리니아 · 엘나스 · 아리안트 · 루디브리엄 · 아쿠아리움 · 리프레 · 무릉
 *  · 오르비스 · 마가티아 · 시간의 신전).
 * 카드 크기 그대로(px) 그려 장식이 늘어나지 않고, 장식은 지면 높이(heightAt)에 맞춰 놓는다.
 * 쌓는 순서: 먼 배경(구름·산·큰 나무·궁전) → 지면(무늬) → 지면 장식 → 날씨(눈)
 */

type TownId = TownDefinition['id']

interface TownStyle {
  /** 마을 고유 하늘 배경 (위 → 중간 → 지평선). 없으면(마을 끔) 카드 배경 그대로 비친다 */
  sky?: [string, string, string]
  /** 밝은 하늘 마을에서 대시보드 좌측 흰 글자 가독성을 지키는 은은한 어둠 베일(0~0.35) */
  skyScrim?: number
  /** 지면 채우기 (위 → 아래) */
  fill: [string, string, string]
  /** 지면 윗선 */
  edge: string
  edgeWidth: number
  /** 지면 윗선 아래에 두껍게 깔아 풀·눈·모래 턱처럼 보이게 하는 선 */
  lip?: { color: string; width: number }
  /** 장식 간격 (px) */
  spacing: number
  /** heightAt: 다른 x의 지면 높이 (전깃줄처럼 이웃 장식과 이을 때) */
  decorate: (
    x: number,
    y: number,
    index: number,
    heightAt: (x: number) => number
  ) => React.ReactNode
  /** 지면 뒤 먼 배경 */
  backdrop?: (scene: Scene) => React.ReactNode
  /** 지면을 마을 바닥 재질 무늬(자갈·벽돌·바위…)로 채운다 */
  ground?: GroundKind
  /** 지면·장식 앞에 내리는 날씨 */
  weather?: (scene: Scene) => React.ReactNode
}

// ─── 장식 ─────────────────────────────────────────────

function Flower({ x, y, color }: { x: number; y: number; color: string }): React.JSX.Element {
  return (
    <g>
      <path d={`M${x} ${y + 1} L${x} ${y - 9}`} stroke="#15803d" strokeWidth={1.2} />
      {[0, 72, 144, 216, 288].map((angle) => (
        <circle
          key={angle}
          cx={x + Math.cos((angle * Math.PI) / 180) * 2.6}
          cy={y - 10 + Math.sin((angle * Math.PI) / 180) * 2.6}
          r={1.8}
          fill={color}
        />
      ))}
      <circle cx={x} cy={y - 10} r={1.4} fill="#fde047" />
    </g>
  )
}

/** 헤네시스 버섯 집 (크림색 벽·아치 문·둥근 창, 주황·노랑 버섯 갓 지붕과 굴뚝) */
function MushroomHouse({
  x,
  y,
  index
}: {
  x: number
  y: number
  index: number
}): React.JSX.Element {
  const yellow = index % 2 === 0
  const cap = yellow ? '#fbbf24' : '#f97316'
  const capEdge = yellow ? '#b45309' : '#c2410c'
  const spot = yellow ? '#fef3c7' : '#fed7aa'
  return (
    <g>
      <rect
        x={x + 5}
        y={y - 33}
        width={3.4}
        height={7}
        fill="#a8a29e"
        stroke="#57534e"
        strokeWidth={0.6}
      />
      <path
        d={`M${x - 8} ${y + 1} V${y - 12} Q${x - 8} ${y - 15} ${x - 5} ${y - 15} H${x + 5} Q${x + 8} ${y - 15} ${x + 8} ${y - 12} V${y + 1} Z`}
        fill="#fef3c7"
        stroke="#c9a46b"
        strokeWidth={1}
      />
      <path
        d={`M${x - 3.6} ${y + 1} V${y - 5.5} Q${x - 0.6} ${y - 10} ${x + 2.4} ${y - 5.5} V${y + 1} Z`}
        fill="#92400e"
      />
      <circle cx={x + 5} cy={y - 9} r={1.9} fill="#7dd3fc" stroke="#a16207" strokeWidth={0.7} />
      <path
        d={`M${x - 15} ${y - 12} Q${x - 14.5} ${y - 30} ${x} ${y - 31} Q${x + 14.5} ${y - 30} ${x + 15} ${y - 12} Q${x + 8} ${y - 15.5} ${x} ${y - 14} Q${x - 8} ${y - 15.5} ${x - 15} ${y - 12} Z`}
        fill={cap}
        stroke={capEdge}
        strokeWidth={1.2}
        strokeLinejoin="round"
      />
      <ellipse cx={x - 7} cy={y - 21} rx={2.6} ry={1.9} fill={spot} />
      <ellipse cx={x + 3} cy={y - 26} rx={2.2} ry={1.5} fill={spot} />
      <ellipse cx={x + 9} cy={y - 18} rx={1.8} ry={1.3} fill={spot} />
    </g>
  )
}

/** 페리온 마른 나무 */
function DeadTree({ x, y }: { x: number; y: number }): React.JSX.Element {
  return (
    <path
      d={`M${x} ${y + 1} L${x} ${y - 22} M${x} ${y - 12} L${x - 7} ${y - 19} M${x} ${y - 16} L${x + 6} ${y - 24} M${x - 4} ${y - 15.5} L${x - 6} ${y - 22}`}
      stroke="#57534e"
      strokeWidth={2}
      strokeLinecap="round"
      fill="none"
    />
  )
}

/** 페리온 토템 */
function Totem({ x, y }: { x: number; y: number }): React.JSX.Element {
  return (
    <g>
      <rect
        x={x - 4.5}
        y={y - 26}
        width={9}
        height={27}
        rx={1.5}
        fill="#92400e"
        stroke="#451a03"
        strokeWidth={1}
      />
      <path
        d={`M${x - 10} ${y - 24} L${x - 4.5} ${y - 21} L${x - 4.5} ${y - 26} Z`}
        fill="#facc15"
      />
      <path
        d={`M${x + 10} ${y - 24} L${x + 4.5} ${y - 21} L${x + 4.5} ${y - 26} Z`}
        fill="#facc15"
      />
      <path
        d={`M${x - 2.5} ${y - 20} h1.5 M${x + 1} ${y - 20} h1.5 M${x - 2} ${y - 16} h4 M${x - 2.5} ${y - 9} h1.5 M${x + 1} ${y - 9} h1.5 M${x - 2} ${y - 5} h4`}
        stroke="#fde68a"
        strokeWidth={1.2}
        strokeLinecap="round"
      />
    </g>
  )
}

/** 엘리니아 큰 나무 */
function ForestTree({ x, y }: { x: number; y: number }): React.JSX.Element {
  return (
    <g>
      <rect x={x - 3} y={y - 30} width={6} height={31} rx={1.5} fill="#78350f" />
      <circle cx={x - 8} cy={y - 30} r={8} fill="#166534" />
      <circle cx={x + 8} cy={y - 30} r={8} fill="#14532d" />
      <circle cx={x} cy={y - 38} r={11} fill="#15803d" />
      <circle cx={x - 3} cy={y - 42} r={3} fill="#4ade80" opacity={0.5} />
    </g>
  )
}

/** 엘나스 눈 덮인 소나무 */
function Pine({ x, y }: { x: number; y: number }): React.JSX.Element {
  return (
    <g>
      <rect x={x - 1.5} y={y - 6} width={3} height={7} fill="#78350f" />
      <path d={`M${x} ${y - 26} L${x - 9} ${y - 6} H${x + 9} Z`} fill="#166534" />
      <path d={`M${x} ${y - 32} L${x - 7} ${y - 16} H${x + 7} Z`} fill="#15803d" />
      <path d={`M${x} ${y - 32} L${x - 3.5} ${y - 24} H${x + 3.5} Z`} fill="#ffffff" />
      <path
        d={`M${x - 9} ${y - 6} Q${x} ${y - 10} ${x + 9} ${y - 6}`}
        stroke="#ffffff"
        strokeWidth={1.5}
        fill="none"
      />
    </g>
  )
}

/** 아리안트 야자수 */
function Palm({ x, y }: { x: number; y: number }): React.JSX.Element {
  const topX = x + 2
  const topY = y - 28
  return (
    <g fill="none" strokeLinecap="round">
      <path
        d={`M${x} ${y + 1} Q${x + 4} ${y - 14} ${topX} ${topY}`}
        stroke="#92400e"
        strokeWidth={3}
      />
      {[
        [-12, 5],
        [13, 6],
        [-8, -6],
        [9, -7]
      ].map(([dx, dy]) => (
        <path
          key={`${dx}${dy}`}
          d={`M${topX} ${topY} Q${topX + dx / 2} ${topY + dy - 5} ${topX + dx} ${topY + dy}`}
          stroke="#16a34a"
          strokeWidth={2.6}
        />
      ))}
    </g>
  )
}

const BLOCK_COLORS = [
  ['#f87171', '#b91c1c'],
  ['#facc15', '#a16207'],
  ['#60a5fa', '#1d4ed8'],
  ['#4ade80', '#15803d']
] as const

/** 루디브리엄 장난감 블록 */
function ToyBlocks({ x, y, index }: { x: number; y: number; index: number }): React.JSX.Element {
  const [fill, stroke] = BLOCK_COLORS[index % BLOCK_COLORS.length]
  const [topFill, topStroke] = BLOCK_COLORS[(index + 2) % BLOCK_COLORS.length]
  return (
    <g strokeWidth={1}>
      <rect x={x - 5} y={y - 9} width={10} height={10} rx={1.5} fill={fill} stroke={stroke} />
      {index % 3 === 0 && (
        <rect
          x={x - 3.5}
          y={y - 17}
          width={8}
          height={8}
          rx={1.5}
          fill={topFill}
          stroke={topStroke}
        />
      )}
    </g>
  )
}

/** 루디브리엄 시계탑 */
function ClockTower({ x, y }: { x: number; y: number }): React.JSX.Element {
  return (
    <g>
      <rect
        x={x - 6}
        y={y - 32}
        width={12}
        height={33}
        fill="#fde68a"
        stroke="#a16207"
        strokeWidth={1}
      />
      <path
        d={`M${x - 8} ${y - 32} L${x} ${y - 43} L${x + 8} ${y - 32} Z`}
        fill="#ef4444"
        stroke="#b91c1c"
        strokeWidth={1}
      />
      <circle cx={x} cy={y - 23} r={4.5} fill="#ffffff" stroke="#a16207" strokeWidth={1} />
      <path
        d={`M${x} ${y - 23} V${y - 26} M${x} ${y - 23} H${x + 2.5}`}
        stroke="#1f2937"
        strokeWidth={1}
        strokeLinecap="round"
      />
      <rect x={x - 2} y={y - 8} width={4} height={9} rx={2} fill="#92400e" />
    </g>
  )
}

/** 아쿠아리움 부채 산호 (메이플스토리 230000000 성 양옆의 가늘고 우아하게 휘어진 보라·다홍 해송 산호) */
function SeaFanCoral({
  x,
  y,
  purple
}: {
  x: number
  y: number
  purple: boolean
}): React.JSX.Element {
  const stroke = purple ? '#7e22ce' : '#be123c'
  const light = purple ? '#d8b4fe' : '#fda4af'
  const dir = purple ? 1 : -1
  return (
    <g
      transform={`translate(${x} ${y}) scale(${dir} 1)`}
      fill="none"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {/* 하프 모양으로 뻗어 오르는 가늘고 풍성한 해송 가지 */}
      <path
        d="M0 1 Q3 -6 2 -14 Q0 -23 -6 -30 M2 -13 Q-3 -17 -9 -28 M2 -11 Q-5 -14 -11 -24 M2 -16 Q5 -22 3 -30 M2 -14 Q8 -19 8 -28 M1 -19 Q-2 -24 -2 -31 M-2 -20 Q-6 -24 -7 -30"
        stroke={stroke}
        strokeWidth={1.65}
      />
      <path
        d="M0 0 Q3 -6 2 -14 Q0 -23 -6 -30 M2 -13 Q-3 -17 -9 -28 M2 -16 Q5 -22 3 -30 M2 -14 Q8 -19 8 -28"
        stroke={light}
        strokeWidth={0.7}
      />
    </g>
  )
}

/** 아쿠아리움 돌고래 이정표 (메이플스토리 230000000 마을 입구의 하늘색 돌고래 화살표 표지판) */
function DolphinSignpost({ x, y }: { x: number; y: number }): React.JSX.Element {
  return (
    <g transform={`translate(${x} ${y})`}>
      <rect
        x={-3}
        y={-14}
        width={6}
        height={15}
        rx={0.8}
        fill="#cbd5e1"
        stroke="#475569"
        strokeWidth={0.75}
      />
      <path d="M-1 -13 V0 M1 -13 V0" stroke="#94a3b8" strokeWidth={0.65} />
      <circle cx={-3.6} cy={-0.6} r={1.8} fill="#f472b6" />
      <circle cx={3.2} cy={-0.4} r={1.5} fill="#fb923c" />
      <path
        d="M-9.5 -21 H4.5 L11 -16.5 L4.5 -12 H-9.5 Z"
        fill="#ea580c"
        stroke="#0f766e"
        strokeWidth={1.3}
        strokeLinejoin="round"
      />
      <path
        d="M-6.5 -16.5 H3.5 M-4 -18.2 V-14.8 M0 -18.2 V-14.8"
        stroke="#fde68a"
        strokeWidth={0.9}
        strokeLinecap="round"
      />
      <circle cx={-8.2} cy={-19.6} r={0.8} fill="#a5f3fc" />
      <circle cx={-8.2} cy={-13.4} r={0.8} fill="#a5f3fc" />
      <circle cx={8.8} cy={-16.5} r={0.8} fill="#a5f3fc" />
      <path
        d="M-6.5 -17.5 Q-7.5 -25 -1 -25.8 Q5 -26 7.5 -22 Q5 -20 1.5 -20.5 Q-1.5 -19 -2.5 -16.2 Q-4.5 -16 -6.5 -17.5 Z"
        fill="#38bdf8"
        stroke="#0369a1"
        strokeWidth={0.75}
        strokeLinejoin="round"
      />
      <path
        d="M-1.5 -24.5 Q1 -25 3.5 -23.2"
        stroke="#e0f2fe"
        strokeWidth={1.1}
        strokeLinecap="round"
        fill="none"
      />
      <circle cx={3.6} cy={-23.2} r={0.85} fill="#0f172a" />
    </g>
  )
}

/** 아쿠아리움 모래 능선 위 작은 뿔산호 묶음 */
function ReefScrub({ x, y, index }: { x: number; y: number; index: number }): React.JSX.Element {
  const palettes = [
    ['#d946ef', '#ef4444', '#f97316'],
    ['#2563eb', '#38bdf8', '#d946ef'],
    ['#ef4444', '#f97316', '#facc15']
  ] as const
  const [c1, c2, c3] = palettes[index % palettes.length]
  return (
    <g transform={`translate(${x} ${y})`} fill="none" strokeLinecap="round">
      <path d="M-6 0 L-7.5 -5 M-6 -2 L-4.5 -6" stroke={c1} strokeWidth={1.35} />
      <path d="M0 0 L-1.5 -7 M0 -2.5 L2 -7.5" stroke={c2} strokeWidth={1.45} />
      <path d="M5.5 0 L4.5 -5 M5.5 -2 L8 -6" stroke={c3} strokeWidth={1.3} />
    </g>
  )
}

/** 리프레 나뭇잎 지붕 둥근 집 */
function LeafHut({ x, y }: { x: number; y: number }): React.JSX.Element {
  return (
    <g>
      <rect
        x={x - 7}
        y={y - 12}
        width={14}
        height={13}
        rx={6}
        fill="#a16207"
        stroke="#713f12"
        strokeWidth={1}
      />
      <rect x={x - 2} y={y - 7} width={4} height={8} rx={2} fill="#451a03" />
      <path
        d={`M${x - 12} ${y - 10} Q${x - 6} ${y - 25} ${x + 2} ${y - 22} Q${x + 12} ${y - 20} ${x + 12} ${y - 10} Q${x} ${y - 14} ${x - 12} ${y - 10} Z`}
        fill="#65a30d"
        stroke="#365314"
        strokeWidth={1}
      />
      <path
        d={`M${x - 8} ${y - 12} Q${x} ${y - 21} ${x + 8} ${y - 13}`}
        stroke="#a3e635"
        strokeWidth={0.8}
        fill="none"
      />
    </g>
  )
}

/** 리프레 둥근 덤불 */
function Bush({ x, y, index }: { x: number; y: number; index: number }): React.JSX.Element {
  const scale = 0.85 + (index % 3) * 0.15
  return (
    <g transform={`translate(${x} ${y}) scale(${scale})`}>
      <circle cx={-6} cy={-4} r={6} fill="#15803d" />
      <circle cx={6} cy={-4} r={6} fill="#166534" />
      <circle cx={0} cy={-8} r={7.5} fill="#16a34a" />
      <circle cx={-2} cy={-11} r={2.2} fill="#86efac" opacity={0.6} />
    </g>
  )
}

/** 리프레 작은 버섯 */
function SmallMushroom({
  x,
  y,
  color
}: {
  x: number
  y: number
  color: string
}): React.JSX.Element {
  return (
    <g>
      <rect x={x - 1.5} y={y - 6} width={3} height={7} rx={1.2} fill="#fef3c7" />
      <path d={`M${x - 5} ${y - 5} Q${x} ${y - 13} ${x + 5} ${y - 5} Z`} fill={color} />
      <circle cx={x - 1.5} cy={y - 8.5} r={0.9} fill="#fff7ed" />
      <circle cx={x + 2} cy={y - 7} r={0.7} fill="#fff7ed" />
    </g>
  )
}

/** 리프레 고사리 */
function Fern({ x, y }: { x: number; y: number }): React.JSX.Element {
  return (
    <g stroke="#4d7c0f" strokeWidth={1.4} strokeLinecap="round" fill="none">
      <path d={`M${x} ${y + 1} Q${x - 2} ${y - 8} ${x - 8} ${y - 12}`} />
      <path d={`M${x} ${y + 1} Q${x + 2} ${y - 9} ${x + 8} ${y - 13}`} />
      <path d={`M${x} ${y + 1} V${y - 13}`} />
    </g>
  )
}

/** 무릉 대나무 (마디가 있는 줄기 셋) */
function Bamboo({ x, y }: { x: number; y: number }): React.JSX.Element {
  return (
    <g>
      {[
        [-4, 22],
        [0, 30],
        [4, 25]
      ].map(([dx, height]) => (
        <g key={dx}>
          <path d={`M${x + dx} ${y + 1} V${y - height}`} stroke="#65a30d" strokeWidth={2.2} />
          <path
            d={`M${x + dx - 1.4} ${y - height * 0.35} h2.8 M${x + dx - 1.4} ${y - height * 0.7} h2.8`}
            stroke="#365314"
            strokeWidth={0.8}
          />
          <path d={`M${x + dx} ${y - height + 3} q4 -1 6 -4 q-4 0 -6 4 Z`} fill="#84cc16" />
        </g>
      ))}
    </g>
  )
}

/** 무릉 석등 */
function StoneLantern({ x, y }: { x: number; y: number }): React.JSX.Element {
  return (
    <g fill="#a8a29e" stroke="#57534e" strokeWidth={0.8}>
      <rect x={x - 4} y={y - 4} width={8} height={5} />
      <rect x={x - 1.5} y={y - 12} width={3} height={8} />
      <rect x={x - 4.5} y={y - 18} width={9} height={6} />
      <rect x={x - 2} y={y - 16.5} width={4} height={3} fill="#fde68a" stroke="none" />
      <path d={`M${x - 6.5} ${y - 18} L${x} ${y - 23} L${x + 6.5} ${y - 18} Z`} />
    </g>
  )
}

/** 커닝시티 쓰레기통 */
function TrashCan({ x, y }: { x: number; y: number }): React.JSX.Element {
  return (
    <g>
      <path d={`M${x - 4} ${y - 8} H${x + 4} L${x + 3.2} ${y + 1} H${x - 3.2} Z`} fill="#94a3b8" />
      <rect x={x - 4.8} y={y - 10} width={9.6} height={2.4} rx={1} fill="#475569" />
      <path
        d={`M${x - 1.5} ${y - 6} V${y - 1} M${x + 1.5} ${y - 6} V${y - 1}`}
        stroke="#475569"
        strokeWidth={0.7}
      />
    </g>
  )
}

/** 오르비스 구름 덩이 */
function CloudPuff({ x, y }: { x: number; y: number }): React.JSX.Element {
  return (
    <g fill="#ffffff">
      <circle cx={x - 5} cy={y - 1} r={4} />
      <circle cx={x} cy={y - 4} r={5} />
      <circle cx={x + 5.5} cy={y - 1.5} r={3.6} />
    </g>
  )
}

/** 오르비스 대리석 기둥 (꼭대기 금빛 장식 구슬) */
function WhitePillar({ x, y }: { x: number; y: number }): React.JSX.Element {
  return (
    <g>
      <rect
        x={x - 3}
        y={y - 18}
        width={6}
        height={19}
        fill="#faf5e8"
        stroke="#c9b991"
        strokeWidth={0.7}
      />
      <path
        d={`M${x - 1} ${y - 16} V${y - 1} M${x + 1} ${y - 16} V${y - 1}`}
        stroke="#e7dcc0"
        strokeWidth={0.6}
      />
      <rect
        x={x - 4.5}
        y={y - 20}
        width={9}
        height={2.5}
        rx={0.8}
        fill="#efe4c8"
        stroke="#c9b991"
        strokeWidth={0.5}
      />
      <circle cx={x} cy={y - 22.5} r={2.2} fill="#f472b6" stroke="#ca8a04" strokeWidth={0.6} />
    </g>
  )
}

/** 마가티아 플라스크 */
function Flask({ x, y, color }: { x: number; y: number; color: string }): React.JSX.Element {
  return (
    <g>
      <path
        d={`M${x - 1.6} ${y - 12} V${y - 7.5} L${x - 5} ${y - 1} Q${x - 5.5} ${y + 1} ${x - 3.5} ${y + 1} H${x + 3.5} Q${x + 5.5} ${y + 1} ${x + 5} ${y - 1} L${x + 1.6} ${y - 7.5} V${y - 12} Z`}
        fill="#e0f2fe"
        fillOpacity={0.7}
        stroke="#475569"
        strokeWidth={0.8}
      />
      <path
        d={`M${x - 3.6} ${y - 3.5} H${x + 3.6} L${x + 4.6} ${y - 0.6} H${x - 4.6} Z`}
        fill={color}
      />
      <circle cx={x + 1} cy={y - 14.5} r={1.1} fill={color} opacity={0.6} />
    </g>
  )
}

/** 시간의 신전 부서진 기둥 */
function BrokenPillar({ x, y }: { x: number; y: number }): React.JSX.Element {
  return (
    <g>
      <path
        d={`M${x - 3.5} ${y + 1} V${y - 13} L${x - 1} ${y - 15} L${x + 1} ${y - 12.5} L${x + 3.5} ${y - 14.5} V${y + 1} Z`}
        fill="#f5efdc"
        stroke="#c9b98a"
        strokeWidth={0.8}
        strokeLinejoin="round"
      />
      <path d={`M${x - 3.5} ${y - 9} H${x + 3.5}`} stroke="#d4a72c" strokeWidth={1.2} />
      <rect x={x - 5} y={y - 1.5} width={10} height={2.5} fill="#e8dfc5" />
    </g>
  )
}

/** 시간의 신전 모래시계 */
function Hourglass({ x, y }: { x: number; y: number }): React.JSX.Element {
  return (
    <g>
      <rect x={x - 4.5} y={y - 13} width={9} height={1.8} rx={0.6} fill="#a16207" />
      <rect x={x - 4.5} y={y - 0.8} width={9} height={1.8} rx={0.6} fill="#a16207" />
      <path
        d={`M${x - 3.5} ${y - 11.2} H${x + 3.5} L${x + 0.6} ${y - 6} L${x + 3.5} ${y - 0.8} H${x - 3.5} L${x - 0.6} ${y - 6} Z`}
        fill="#fdf4ff"
        stroke="#c084fc"
        strokeWidth={0.7}
        strokeLinejoin="round"
      />
      <path d={`M${x - 2.4} ${y - 1.6} H${x + 2.4} L${x} ${y - 4.5} Z`} fill="#fbbf24" />
    </g>
  )
}

function Sparkle({
  x,
  y,
  size,
  color,
  delay
}: {
  x: number
  y: number
  size: number
  color: string
  delay: number
}): React.JSX.Element {
  return (
    <path
      className="pet-twinkle"
      style={{ animationDelay: `${delay}s` }}
      d={`M${x} ${y - size} Q${x} ${y} ${x + size} ${y} Q${x} ${y} ${x} ${y + size} Q${x} ${y} ${x - size} ${y} Q${x} ${y} ${x} ${y - size} Z`}
      fill={color}
    />
  )
}

/** 헤네시스·엘리니아 둥근 나무 */
function RoundTree({ x, y, index }: { x: number; y: number; index: number }): React.JSX.Element {
  const scale = 0.9 + (index % 3) * 0.1
  return (
    <g transform={`translate(${x} ${y}) scale(${scale})`}>
      <path d="M-1.8 1 V-14 H1.8 V1 Z" fill="#78350f" />
      <circle cx={-6} cy={-17} r={6.5} fill="#15803d" />
      <circle cx={6} cy={-16} r={6} fill="#166534" />
      <circle cx={0} cy={-23} r={8} fill="#22c55e" />
      <circle cx={-2.5} cy={-26} r={2.6} fill="#86efac" opacity={0.7} />
    </g>
  )
}

/** 페리온 원뿔 천막 (붉은 띠 무늬·꼭대기에 엇갈린 장대) */
function Teepee({ x, y }: { x: number; y: number }): React.JSX.Element {
  return (
    <g>
      <path
        d={`M${x - 3.5} ${y - 25} L${x + 1} ${y - 17} M${x + 3.5} ${y - 25} L${x - 1} ${y - 17}`}
        stroke="#78350f"
        strokeWidth={1.3}
        strokeLinecap="round"
      />
      <path
        d={`M${x - 11} ${y + 1} L${x} ${y - 20} L${x + 11} ${y + 1} Z`}
        fill="#f5e6c8"
        stroke="#a16207"
        strokeWidth={1}
        strokeLinejoin="round"
      />
      <path d={`M${x - 8.4} ${y - 4} H${x + 8.4}`} stroke="#b91c1c" strokeWidth={2} />
      <path
        d={`M${x - 5.5} ${y - 9} l1.8 -2 l1.8 2 l1.8 -2 l1.8 2 l1.8 -2 l1.8 2`}
        stroke="#b91c1c"
        strokeWidth={1}
        fill="none"
        strokeLinejoin="round"
      />
      <path d={`M${x - 3} ${y + 1} L${x} ${y - 7} L${x + 3} ${y + 1} Z`} fill="#78350f" />
    </g>
  )
}

/** 커닝시티 전신주 (가로대·변압기·매달린 등, 다음 전신주까지 처진 전깃줄) */
function UtilityPole({
  x,
  y,
  nextX,
  nextY
}: {
  x: number
  y: number
  nextX: number
  nextY: number
}): React.JSX.Element {
  const top = y - 36
  const nextTop = nextY - 36
  return (
    <g>
      <path
        d={`M${x - 6} ${top + 4} Q${(x + nextX) / 2 - 6} ${Math.max(top, nextTop) + 14} ${nextX - 6} ${nextTop + 4} M${x + 6} ${top + 4} Q${(x + nextX) / 2 + 6} ${Math.max(top, nextTop) + 12} ${nextX + 6} ${nextTop + 4}`}
        stroke="#1f2937"
        strokeWidth={0.8}
        fill="none"
        opacity={0.65}
      />
      <rect x={x - 1.3} y={top} width={2.6} height={y + 1 - top} fill="#6b7280" />
      <rect x={x - 7.5} y={top + 3} width={15} height={1.8} rx={0.6} fill="#4b5563" />
      <circle cx={x - 6} cy={top + 2.6} r={0.9} fill="#e5e7eb" />
      <circle cx={x + 6} cy={top + 2.6} r={0.9} fill="#e5e7eb" />
      <rect
        x={x + 1.3}
        y={top + 9}
        width={4.5}
        height={6}
        rx={0.8}
        fill="#9ca3af"
        stroke="#4b5563"
        strokeWidth={0.6}
      />
      <path
        d={`M${x - 1.3} ${top + 16} H${x - 5} V${top + 18}`}
        stroke="#4b5563"
        strokeWidth={0.9}
        fill="none"
      />
      <circle cx={x - 5} cy={top + 20.5} r={5} fill="#fde68a" opacity={0.3} />
      <path
        d={`M${x - 7} ${top + 18} H${x - 3} L${x - 3.6} ${top + 21.5} H${x - 6.4} Z`}
        fill="#374151"
      />
      <ellipse cx={x - 5} cy={top + 21.4} rx={1.4} ry={0.8} fill="#fde68a" />
    </g>
  )
}

/** 커닝시티 공사장 콘크리트 관 */
function ConcretePipes({ x, y }: { x: number; y: number }): React.JSX.Element {
  const pipe = (px: number, py: number): React.ReactNode => (
    <g key={`${px}-${py}`}>
      <rect
        x={px - 7}
        y={py - 7}
        width={14}
        height={7}
        rx={1}
        fill="#9ca3af"
        stroke="#4b5563"
        strokeWidth={0.7}
      />
      <ellipse
        cx={px + 7}
        cy={py - 3.5}
        rx={2.6}
        ry={3.5}
        fill="#d1d5db"
        stroke="#4b5563"
        strokeWidth={0.7}
      />
      <ellipse cx={px + 7} cy={py - 3.5} rx={1.4} ry={2.1} fill="#374151" />
    </g>
  )
  return (
    <g>
      {pipe(x - 4, y + 1)}
      {pipe(x + 4, y + 1)}
      {pipe(x, y - 6)}
    </g>
  )
}

/** 엘리니아 나무 위 오두막 (크림색 둥근 몸통·고깔 지붕·덩굴) */
function TreeHut({ x, y, index }: { x: number; y: number; index: number }): React.JSX.Element {
  const roof = ['#dc2626', '#2563eb', '#16a34a'][index % 3]
  return (
    <g>
      <path
        d={`M${x - 6} ${y + 1} V${y - 14} Q${x - 7} ${y - 18} ${x - 5} ${y - 19} H${x + 5} Q${x + 7} ${y - 18} ${x + 6} ${y - 14} V${y + 1} Q${x} ${y + 3} ${x - 6} ${y + 1} Z`}
        fill="#fef9e7"
        stroke="#a3a37a"
        strokeWidth={0.9}
      />
      <rect x={x - 6.5} y={y - 15} width={13} height={1.8} fill="#facc15" />
      <path
        d={`M${x - 2.4} ${y + 1} V${y - 6} Q${x} ${y - 9} ${x + 2.4} ${y - 6} V${y + 1} Z`}
        fill="#b45309"
      />
      <path
        d={`M${x - 9} ${y - 18} L${x} ${y - 32} L${x + 9} ${y - 18} Q${x} ${y - 20} ${x - 9} ${y - 18} Z`}
        fill={roof}
        stroke="#1f2937"
        strokeWidth={0.6}
        strokeLinejoin="round"
      />
      <path
        d={`M${x + 5.5} ${y - 19} Q${x + 8} ${y - 10} ${x + 5} ${y - 3} M${x - 5.5} ${y - 12} Q${x - 8} ${y - 6} ${x - 5.5} ${y}`}
        stroke="#4d7c0f"
        strokeWidth={1.2}
        fill="none"
        strokeLinecap="round"
      />
      <circle cx={x + 7} cy={y - 11} r={1.3} fill="#65a30d" />
      <circle cx={x - 7} cy={y - 6} r={1.2} fill="#65a30d" />
    </g>
  )
}

/** 엘나스 눈 덮인 나무 오두막 (빛나는 창·굴뚝) */
function SnowCottage({ x, y }: { x: number; y: number }): React.JSX.Element {
  return (
    <g>
      <rect x={x + 4} y={y - 26} width={3.5} height={8} fill="#7c4a24" />
      <rect x={x + 3.5} y={y - 27.5} width={4.5} height={2} rx={1} fill="#ffffff" />
      <rect
        x={x - 9}
        y={y - 12}
        width={18}
        height={13}
        fill="#c08457"
        stroke="#7c4a24"
        strokeWidth={0.9}
      />
      <path
        d={`M${x - 9} ${y - 6} H${x + 9} M${x - 3} ${y - 12} V${y + 1}`}
        stroke="#7c4a24"
        strokeWidth={0.8}
      />
      <rect
        x={x + 2}
        y={y - 10}
        width={5}
        height={4}
        fill="#fde68a"
        stroke="#7c4a24"
        strokeWidth={0.6}
      />
      <rect x={x - 7.5} y={y - 4.5} width={3.6} height={5.5} fill="#5b3418" />
      <path
        d={`M${x - 12} ${y - 11} L${x} ${y - 23} L${x + 12} ${y - 11} Z`}
        fill="#9a5b2e"
        stroke="#5b3418"
        strokeWidth={0.8}
        strokeLinejoin="round"
      />
      <path
        d={`M${x - 13} ${y - 10.5} L${x} ${y - 24.5} L${x + 13} ${y - 10.5} Q${x + 9} ${y - 12.5} ${x + 6} ${y - 11.5} Q${x + 3} ${y - 14.5} ${x} ${y - 12.5} Q${x - 4} ${y - 14} ${x - 6} ${y - 11.8} Q${x - 9.5} ${y - 13} ${x - 13} ${y - 10.5} Z`}
        fill="#ffffff"
        stroke="#cbd5e1"
        strokeWidth={0.6}
        strokeLinejoin="round"
      />
    </g>
  )
}

/** 아리안트 차양 노점 (사암 진열대·줄무늬 천막) */
function MarketStall({ x, y, index }: { x: number; y: number; index: number }): React.JSX.Element {
  const awning = index % 2 === 0 ? '#2563eb' : '#dc2626'
  return (
    <g>
      <path
        d={`M${x - 9} ${y + 1} V${y - 19} M${x + 9} ${y + 1} V${y - 19}`}
        stroke="#7c5a35"
        strokeWidth={1.4}
      />
      <rect
        x={x - 10}
        y={y - 7}
        width={20}
        height={8}
        rx={1}
        fill="#e2b878"
        stroke="#9a6a33"
        strokeWidth={0.9}
      />
      <circle cx={x - 5} cy={y - 8.5} r={1.8} fill="#ea580c" />
      <circle cx={x - 1.2} cy={y - 8.5} r={1.6} fill="#facc15" />
      <rect x={x + 2.5} y={y - 11} width={4} height={4} rx={0.6} fill="#a16207" />
      <path
        d={`M${x - 12} ${y - 19} H${x + 12} L${x + 11} ${y - 14} Q${x + 8.3} ${y - 12} ${x + 5.5} ${y - 14} Q${x + 2.8} ${y - 12} ${x} ${y - 14} Q${x - 2.8} ${y - 12} ${x - 5.5} ${y - 14} Q${x - 8.3} ${y - 12} ${x - 11} ${y - 14} Z`}
        fill={awning}
        stroke="#1e293b"
        strokeWidth={0.5}
        strokeLinejoin="round"
      />
      <path
        d={`M${x - 6} ${y - 19} V${y - 14} M${x} ${y - 19} V${y - 14} M${x + 6} ${y - 19} V${y - 14}`}
        stroke="#ffffff"
        strokeWidth={2}
        opacity={0.75}
      />
    </g>
  )
}

/** 아리안트 사암 담벼락 (아치 문·톱니 위쪽) */
function SandArch({ x, y }: { x: number; y: number }): React.JSX.Element {
  return (
    <g>
      <path
        d={`M${x - 12} ${y + 1} V${y - 15} H${x - 9} V${y - 18} H${x - 5} V${y - 15} H${x - 2} V${y - 18} H${x + 2} V${y - 15} H${x + 5} V${y - 18} H${x + 9} V${y - 15} H${x + 12} V${y + 1} Z`}
        fill="#e2b878"
        stroke="#9a6a33"
        strokeWidth={0.9}
        strokeLinejoin="round"
      />
      <path
        d={`M${x - 4.5} ${y + 1} V${y - 6} Q${x - 4.5} ${y - 11} ${x} ${y - 11} Q${x + 4.5} ${y - 11} ${x + 4.5} ${y - 6} V${y + 1} Z`}
        fill="#7c4a1e"
      />
      <path
        d={`M${x - 12} ${y - 9} H${x - 6.5} M${x + 6.5} ${y - 9} H${x + 12}`}
        stroke="#c8955a"
        strokeWidth={0.8}
      />
    </g>
  )
}

/** 루디브리엄 장난감 가로등 (파란 기둥·양쪽 동그란 등) */
function ToyLamp({ x, y }: { x: number; y: number }): React.JSX.Element {
  return (
    <g>
      <rect x={x - 3.5} y={y - 2} width={7} height={3} rx={1} fill="#1d4ed8" />
      <rect x={x - 1.1} y={y - 24} width={2.2} height={23} fill="#3b82f6" />
      <path
        d={`M${x - 5} ${y - 24} H${x + 5}`}
        stroke="#1d4ed8"
        strokeWidth={1.4}
        strokeLinecap="round"
      />
      <circle cx={x - 5} cy={y - 21.5} r={2.8} fill="#fef9c3" stroke="#f59e0b" strokeWidth={0.8} />
      <circle cx={x + 5} cy={y - 21.5} r={2.8} fill="#fef9c3" stroke="#f59e0b" strokeWidth={0.8} />
      <path d={`M${x - 3} ${y - 24} L${x} ${y - 30} L${x + 3} ${y - 24} Z`} fill="#ef4444" />
    </g>
  )
}

/** 아쿠아리움 꽃송이 산호 나무 (메이플스토리 230000000 노랑·분홍 뭉게 산호 나무) */
function CoralTree({ x, y, gold }: { x: number; y: number; gold: boolean }): React.JSX.Element {
  const dark = gold ? '#ca8a04' : '#be185d'
  const mid = gold ? '#facc15' : '#f472b6'
  const light = gold ? '#fef9c3' : '#fce7f3'
  const stem = gold ? '#fef3c7' : '#fdf2f8'
  return (
    <g transform={`translate(${x} ${y})`}>
      <path
        d="M0 1 V-12 M0 -5 L-6 -12 M0 -7 L6 -13 M-2 -10 L-4.5 -18 M2 -10 L4.5 -19 M0 -12 V-21"
        stroke={stem}
        strokeWidth={1.5}
        strokeLinecap="round"
        fill="none"
      />
      {[
        [-8.2, -10.5, 3, dark],
        [-5, -13.5, 3.2, dark],
        [8, -10, 2.9, dark],
        [5.2, -13, 3.1, dark],
        [-7, -16, 3, mid],
        [-2.8, -18.5, 3.4, mid],
        [2.8, -18.5, 3.3, mid],
        [6.8, -15.5, 3, mid],
        [0, -22, 3.6, mid],
        [-4.5, -20.5, 2.7, mid],
        [4.5, -20, 2.6, mid],
        [-7.5, -13.5, 1.7, light],
        [-3.4, -17, 1.9, light],
        [0.4, -23.4, 2, light],
        [3.8, -18, 1.8, light],
        [6.6, -13.8, 1.6, light],
        [-1.4, -20, 1.3, '#ffffff'],
        [2, -15, 1.4, '#ffffff']
      ].map(([bx, by, br, fill], index) => (
        <circle
          key={index}
          cx={bx as number}
          cy={by as number}
          r={br as number}
          fill={fill as string}
        />
      ))}
    </g>
  )
}

/** 무릉 소나무 (휘어진 줄기·납작한 솔잎 덩이) */
function AsianPine({ x, y }: { x: number; y: number }): React.JSX.Element {
  return (
    <g>
      <path
        d={`M${x} ${y + 1} Q${x - 3} ${y - 10} ${x + 2} ${y - 18} Q${x + 5} ${y - 23} ${x + 1} ${y - 28} M${x + 1} ${y - 16} Q${x + 7} ${y - 18} ${x + 10} ${y - 17}`}
        stroke="#78350f"
        strokeWidth={2.4}
        strokeLinecap="round"
        fill="none"
      />
      <ellipse cx={x - 4} cy={y - 20} rx={7} ry={2.8} fill="#166534" />
      <ellipse cx={x + 9} cy={y - 18.5} rx={6} ry={2.6} fill="#166534" />
      <ellipse cx={x + 1} cy={y - 29} rx={8} ry={3.2} fill="#166534" />
      <ellipse cx={x - 4} cy={y - 21.2} rx={5} ry={1.6} fill="#22c55e" />
      <ellipse cx={x + 9} cy={y - 19.6} rx={4} ry={1.4} fill="#22c55e" />
      <ellipse cx={x + 1} cy={y - 30.4} rx={5.6} ry={1.8} fill="#22c55e" />
    </g>
  )
}

/** 오르비스 화분 원뿔 정원수 */
function Topiary({ x, y }: { x: number; y: number }): React.JSX.Element {
  return (
    <g>
      <path
        d={`M${x - 5} ${y + 1} L${x - 6} ${y - 5} H${x + 6} L${x + 5} ${y + 1} Z`}
        fill="#f1f5f9"
        stroke="#94a3b8"
        strokeWidth={0.8}
      />
      <path
        d={`M${x - 5} ${y - 5} Q${x - 6.5} ${y - 14} ${x} ${y - 27} Q${x + 6.5} ${y - 14} ${x + 5} ${y - 5} Z`}
        fill="#15803d"
        stroke="#14532d"
        strokeWidth={0.8}
      />
      <path
        d={`M${x - 2} ${y - 8} Q${x - 3} ${y - 15} ${x} ${y - 23}`}
        stroke="#4ade80"
        strokeWidth={1.2}
        fill="none"
        opacity={0.7}
      />
    </g>
  )
}

/** 마가티아 깃발 가로등 */
function BannerLamp({ x, y, index }: { x: number; y: number; index: number }): React.JSX.Element {
  const banner = index % 2 === 0 ? '#ea580c' : '#2563eb'
  return (
    <g>
      <circle cx={x} cy={y - 28} r={6} fill="#fde68a" opacity={0.3} />
      <rect x={x - 0.9} y={y - 26} width={1.8} height={27} fill="#374151" />
      <rect
        x={x - 2.6}
        y={y - 31}
        width={5.2}
        height={5}
        rx={1}
        fill="#fde68a"
        stroke="#374151"
        strokeWidth={0.8}
      />
      <path d={`M${x - 3} ${y - 31} L${x} ${y - 34} L${x + 3} ${y - 31} Z`} fill="#374151" />
      <path
        d={`M${x + 0.9} ${y - 23} H${x + 6.5} V${y - 13} L${x + 3.7} ${y - 15} L${x + 0.9} ${y - 13} Z`}
        fill={banner}
        stroke="#1f2937"
        strokeWidth={0.5}
      />
    </g>
  )
}

// ─── 마을 ─────────────────────────────────────────────

const TOWN_STYLES: Record<TownId, TownStyle> = {
  // 버섯 마을: 맑은 하늘과 구릉 초원·원경 버섯집, 이끼 낀 자갈 지면에 버섯집·나무, 뒤로 궁수 교육원 큰 버섯 집
  henesys: {
    sky: ['#2271c4', '#4fa3e0', '#a4daf6'],
    skyScrim: 0.24,
    fill: ['#d4dde6', '#b6c3d1', '#5c6e82'],
    edge: '#d9f99d',
    edgeWidth: 1.8,
    lip: { color: '#22c55e', width: 5.5 },
    ground: 'cobble',
    spacing: 42,
    weather: (scene) => <Weather scene={scene} kind="petals" />,
    backdrop: (scene) => (
      <>
        <HenesysVista scene={scene} />
        <Clouds scene={scene} opacity={0.62} />
        <MushroomHall scene={scene} />
      </>
    ),
    decorate: (x, y, index) =>
      index % 5 === 1 ? (
        <MushroomHouse key={index} x={x} y={y} index={index} />
      ) : index % 5 === 3 ? (
        <RoundTree key={index} x={x} y={y} index={index} />
      ) : index % 5 === 0 ? (
        <Flower key={index} x={x} y={y} color={index % 2 === 0 ? '#f9a8d4' : '#ffffff'} />
      ) : null
  },
  // 바위산 전사 마을: 탁 트인 밝은 고원 황무지 하늘과 층층이 펼쳐진 메사 절벽·뼈 화석, 사암 지면에 천막·토템·마른 나무, 뒤로 전사의 성전
  perion: {
    sky: ['#4c82ad', '#b89a76', '#f2cea4'],
    skyScrim: 0.22,
    fill: ['#dda66c', '#bf864c', '#734a22'],
    edge: '#faebd2',
    edgeWidth: 1.8,
    lip: { color: '#ca8f54', width: 4 },
    ground: 'sandstone',
    spacing: 44,
    weather: (scene) => <Weather scene={scene} kind="dust" />,
    backdrop: (scene) => (
      <>
        <PerionVista scene={scene} />
        <Clouds scene={scene} color="#fff7ed" opacity={0.44} density={0.65} />
        <TotemGate scene={scene} />
      </>
    ),
    decorate: (x, y, index) =>
      index % 5 === 1 ? (
        <Teepee key={index} x={x} y={y} />
      ) : index % 5 === 3 ? (
        <Totem key={index} x={x} y={y} />
      ) : index % 5 === 0 ? (
        <DeadTree key={index} x={x} y={y} />
      ) : null
  },
  // 뒷골목 도시: 야경 스모그 하늘과 마천루·고가 지하철 다리, 붉은 벽돌 길에 전신주·콘크리트 관, 뒤로 퓨전바 재즈와 G-5 크레인
  'kerning-city': {
    sky: ['#141933', '#272f52', '#4c5673'],
    fill: ['#965536', '#744026', '#331a0d'],
    edge: '#c79370',
    edgeWidth: 1.8,
    lip: { color: '#64748b', width: 3.5 },
    ground: 'red-bricks',
    spacing: 46,
    weather: (scene) => <Weather scene={scene} kind="dust" />,
    backdrop: (scene) => (
      <>
        <CitySkyline scene={scene} />
        <KerningTower scene={scene} />
      </>
    ),
    decorate: (x, y, index, heightAt) =>
      index % 4 === 1 ? (
        <UtilityPole key={index} x={x} y={y} nextX={x + 184} nextY={heightAt(x + 184)} />
      ) : index % 6 === 3 ? (
        <ConcretePipes key={index} x={x} y={y} />
      ) : index % 6 === 0 ? (
        <TrashCan key={index} x={x} y={y} />
      ) : null
  },
  // 요정의 숲: 울창한 초록 수관 사이로 따뜻한 햇살이 쏟아지는 숲, 이끼·뿌리 땅에 오두막·나무, 뒤로 마법 도서관 덩굴 나무집
  ellinia: {
    sky: ['#1c6e4e', '#3da16d', '#a2e3a1'],
    skyScrim: 0.24,
    fill: ['#4fa369', '#34784d', '#1c4a2e'],
    edge: '#ecfccb',
    edgeWidth: 1.8,
    lip: { color: '#65a30d', width: 5 },
    ground: 'moss-earth',
    spacing: 44,
    weather: (scene) => <Weather scene={scene} kind="leaves" />,
    backdrop: (scene) => (
      <>
        <ElliniaVista scene={scene} />
        <GiantTree scene={scene} />
      </>
    ),
    decorate: (x, y, index) =>
      index % 5 === 1 ? (
        <TreeHut key={index} x={x} y={y} index={Math.floor(index / 5)} />
      ) : index % 5 === 3 ? (
        <ForestTree key={index} x={x} y={y} />
      ) : index % 5 === 0 ? (
        <Sparkle
          key={index}
          x={x}
          y={y - 14 - (index % 3) * 8}
          size={1.8}
          color="#d9f99d"
          delay={index * 0.43}
        />
      ) : null
  },
  // 눈 덮인 산 마을: 화창한 겨울 설산 하늘과 2단 빙하 봉우리·침엽수, 서리 낀 바위 지면에 오두막·소나무, 뒤로 장로의 관저
  'el-nath': {
    sky: ['#3b87cc', '#7ac2f2', '#e0f4ff'],
    skyScrim: 0.24,
    fill: ['#eaf3fc', '#cde0f2', '#8aa8c7'],
    edge: '#ffffff',
    edgeWidth: 1.8,
    lip: { color: '#f8fafc', width: 5.5 },
    ground: 'ice-rock',
    spacing: 44,
    backdrop: (scene) => (
      <>
        <ElNathVista scene={scene} />
        <Clouds scene={scene} color="#ffffff" opacity={0.62} density={0.72} />
        <SnowLodge scene={scene} />
      </>
    ),
    weather: (scene) => <Weather scene={scene} kind="snow" />,
    decorate: (x, y, index) =>
      index % 5 === 1 ? (
        <SnowCottage key={index} x={x} y={y} />
      ) : index % 5 === 3 ? (
        <Pine key={index} x={x} y={y} />
      ) : index % 5 === 0 ? (
        <Sparkle
          key={index}
          x={x + 8}
          y={y - 14 - (index % 3) * 8}
          size={1.9}
          color="#ffffff"
          delay={index * 0.37}
        />
      ) : null
  },
  // 사막 도시: 태양이 작열하는 황금 사막 하늘과 눈부신 모래 언덕·원경 궁전 실루엣, 바람결 모래 지면에 야자수·노점·아치, 뒤로 아리안트 궁전
  ariant: {
    sky: ['#d97d26', '#f7bc54', '#fff3c4'],
    skyScrim: 0.25,
    fill: ['#fae09e', '#e8ba68', '#b07b34'],
    edge: '#fffbeb',
    edgeWidth: 1.8,
    lip: { color: '#f7cf79', width: 4 },
    ground: 'sand',
    spacing: 46,
    // 구름 한 점 없이 태양이 내리쬐고, 뜨거운 지면 위로 아지랑이가 피어오른다
    weather: (scene) => <HeatHaze scene={scene} />,
    backdrop: (scene) => (
      <>
        <BlazingSun scene={scene} />
        <AriantVista scene={scene} />
        <DesertPalace scene={scene} />
      </>
    ),
    decorate: (x, y, index) =>
      index % 5 === 1 ? (
        <Palm key={index} x={x} y={y} />
      ) : index % 5 === 3 ? (
        <MarketStall key={index} x={x} y={y} index={index >> 2} />
      ) : index % 6 === 0 ? (
        <SandArch key={index} x={x} y={y} />
      ) : null
  },
  // 장난감 도시: 동화 같은 푸른 하늘과 원경 장난감 성·공중 블록 발판, 노란 레고 블록 지면에 시계탑·가로등, 뒤로 거대 자명종 시계탑
  ludibrium: {
    sky: ['#2268c9', '#4c99e6', '#a8d4f8'],
    skyScrim: 0.24,
    fill: ['#ebd060', '#d1a832', '#7c5914'],
    edge: '#fef9c3',
    edgeWidth: 1.8,
    lip: { color: '#eab308', width: 4 },
    ground: 'toy-bricks',
    spacing: 46,
    weather: (scene) => <Weather scene={scene} kind="bubbles" />,
    backdrop: (scene) => (
      <>
        <LudibriumVista scene={scene} />
        <Clouds scene={scene} color="#fdf4ff" opacity={0.55} density={0.8} />
        <ToyCastle scene={scene} />
      </>
    ),
    decorate: (x, y, index) =>
      index % 5 === 1 ? (
        <ClockTower key={index} x={x} y={y} />
      ) : index % 5 === 3 ? (
        <ToyLamp key={index} x={x} y={y} />
      ) : index % 5 === 0 ? (
        <ToyBlocks key={index} x={x} y={y} index={index} />
      ) : null
  },
  // 바닷속 도시: 수면 빛결과 깊은 바다·원경 암초와 물고기 떼, 청회색 암초 지면에 산호·돌고래 이정표, 뒤로 소라 껍데기 성
  aquarium: {
    sky: ['#0b6b96', '#094875', '#062c52'],
    fill: ['#6b81b0', '#4f6491', '#223052'],
    edge: '#f2d896',
    edgeWidth: 1.8,
    lip: { color: '#b5924d', width: 5 },
    ground: 'reef-rock',
    spacing: 44,
    weather: (scene) => <Weather scene={scene} kind="bubbles" />,
    backdrop: (scene) => (
      <>
        <AquariumVista scene={scene} />
        <LightRays scene={scene} />
        <AquariumFloaters scene={scene} />
        <ShellCastle scene={scene} />
      </>
    ),
    decorate: (x, y, index) =>
      index === 1 ? (
        <DolphinSignpost key={index} x={x} y={y} />
      ) : index % 5 === 3 ? (
        <CoralTree key={index} x={x} y={y} gold={index % 10 === 3} />
      ) : index % 5 === 0 ? (
        <SeaFanCoral key={index} x={x} y={y} purple={index % 10 === 0} />
      ) : index % 5 === 2 ? (
        <ReefScrub key={index} x={x} y={y} index={index} />
      ) : null
  },
  // 용의 숲: 햇살이 환하게 비치는 용의 협곡 원경과 초록 원시림, 뿌리 얽힌 흙 지면에 나뭇잎 집·덤불·버섯, 뒤로 촌장 나무집과 거대한 드래곤 알
  leafre: {
    sky: ['#2c8ec7', '#60c2dc', '#c6f2d8'],
    skyScrim: 0.24,
    fill: ['#d4b07f', '#b58d5a', '#73532f'],
    edge: '#ecfccb',
    edgeWidth: 1.8,
    lip: { color: '#65a30d', width: 5 },
    ground: 'earth',
    spacing: 44,
    weather: (scene) => <Weather scene={scene} kind="leaves" />,
    backdrop: (scene) => (
      <>
        <LeafreVista scene={scene} />
        <Clouds scene={scene} color="#ffffff" opacity={0.48} density={0.62} />
        <LightRays scene={scene} color="#fefce8" strength={0.38} />
        <FlyingWyverns scene={scene} />
        <GiantDragonEgg scene={scene} />
        <LeafreTreeHouse scene={scene} />
      </>
    ),
    decorate: (x, y, index) =>
      index % 6 === 1 ? (
        <LeafHut key={index} x={x} y={y} />
      ) : index % 6 === 3 ? (
        <Bush key={index} x={x} y={y} index={index} />
      ) : index % 6 === 5 ? (
        <SmallMushroom key={index} x={x} y={y} color={index % 12 === 5 ? '#ef4444' : '#f97316'} />
      ) : index % 6 === 0 ? (
        <Fern key={index} x={x} y={y} />
      ) : null
  },
  // 동양풍 산: 화창한 비취 하늘·맑은 봉우리·폭포·복숭아꽃 가지, 돌벽돌 길에 소나무·대나무·석등, 뒤로 무릉 누각과 판다 일주문
  'mu-lung': {
    sky: ['#3c9cb3', '#7bd0d4', '#e0f7ee'],
    skyScrim: 0.24,
    fill: ['#f2eadb', '#ddd2be', '#91826b'],
    edge: '#ffffff',
    edgeWidth: 1.8,
    lip: { color: '#e5dcc8', width: 4 },
    ground: 'stone-bricks',
    spacing: 46,
    weather: (scene) => <Weather scene={scene} kind="petals" />,
    backdrop: (scene) => (
      <>
        <KarstPeaks scene={scene} />
        <Clouds scene={scene} color="#ffffff" opacity={0.58} density={0.72} />
        <Pagoda scene={scene} />
      </>
    ),
    decorate: (x, y, index) =>
      index % 5 === 1 ? (
        <AsianPine key={index} x={x} y={y} />
      ) : index % 5 === 3 ? (
        <Bamboo key={index} x={x} y={y} />
      ) : index % 5 === 0 ? (
        <StoneLantern key={index} x={x} y={y} />
      ) : null
  },
  // 하늘섬 도시: 푸른 천공·분홍 구름 띠·원경 신전섬, 파스텔 모자이크 돌길과 구름바다에 대리석 기둥·정원수, 뒤로 날개 달린 오르비스 탑
  orbis: {
    sky: ['#1d63c2', '#4a95e8', '#c8e4fb'],
    skyScrim: 0.24,
    fill: ['#efe4cc', '#d1c2a0', '#7a6c4f'],
    edge: '#ffffff',
    edgeWidth: 1.8,
    lip: { color: '#f8fafc', width: 5 },
    ground: 'pastel-cobble',
    spacing: 46,
    // 카드 아래쪽을 구름 바다로 덮어 지면이 구름 위에 뜬 섬처럼 보이게 한다
    weather: (scene) => <CloudSea scene={scene} />,
    backdrop: (scene) => (
      <>
        <OrbisVista scene={scene} />
        <Clouds scene={scene} opacity={0.55} density={0.85} />
        <OrbisTower scene={scene} />
      </>
    ),
    decorate: (x, y, index) =>
      index % 5 === 1 ? (
        <WhitePillar key={index} x={x} y={y} />
      ) : index % 5 === 3 ? (
        <Topiary key={index} x={x} y={y} />
      ) : index % 5 === 0 ? (
        <CloudPuff key={index} x={x} y={y} />
      ) : index % 5 === 4 ? (
        <Sparkle
          key={index}
          x={x + 6}
          y={y - 16 - (index % 3) * 8}
          size={1.8}
          color="#fef9c3"
          delay={index * 0.41}
        />
      ) : null
  },
  // 연금술 도시: 거대한 보름달과 별빛 밤하늘·달빛 사막 언덕, 배수구 있는 어두운 돌길에 깃발 가로등·플라스크, 뒤로 제뉴미스트·알카드노 협회
  magatia: {
    sky: ['#110f26', '#241f47', '#493d66'],
    fill: ['#4b4866', '#33314a', '#151424'],
    edge: '#9c99bd',
    edgeWidth: 1.8,
    lip: { color: '#3b3954', width: 4 },
    ground: 'dark-bricks',
    spacing: 46,
    weather: (scene) => <Weather scene={scene} kind="dust" />,
    backdrop: (scene) => (
      <>
        <MagatiaVista scene={scene} />
        <AlchemyLab scene={scene} />
      </>
    ),
    decorate: (x, y, index) =>
      index % 5 === 1 ? (
        <BannerLamp key={index} x={x} y={y} index={index >> 2} />
      ) : index % 5 === 3 ? (
        <Flask key={index} x={x} y={y} color={index % 10 === 3 ? '#4ade80' : '#c084fc'} />
      ) : null
  },
  // 에메랄드 하늘의 신전: 환하고 신비로운 에메랄드 오로라와 거대 모래시계 문양, 아치 돌다리 지면에 부서진 기둥·모래시계, 뒤로 세 개의 문 회랑
  'temple-of-time': {
    sky: ['#1e968f', '#4cc9b2', '#c8f9e8'],
    skyScrim: 0.24,
    fill: ['#f2ecdc', '#ded5be', '#9e9278'],
    edge: '#ffffff',
    edgeWidth: 1.8,
    lip: { color: '#ebe3cc', width: 4.5 },
    ground: 'temple-cobble',
    spacing: 46,
    weather: (scene) => <Weather scene={scene} kind="petals" />,
    backdrop: (scene) => (
      <>
        <TempleOfTimeVista scene={scene} />
        <Clouds scene={scene} color="#ffffff" opacity={0.55} density={0.68} />
        <TimeTemple scene={scene} />
      </>
    ),
    decorate: (x, y, index) =>
      index % 5 === 1 ? (
        <BrokenPillar key={index} x={x} y={y} />
      ) : index % 5 === 3 ? (
        <Hourglass key={index} x={x} y={y} />
      ) : index % 5 === 0 ? (
        <Sparkle
          key={index}
          x={x}
          y={y - 12 - (index % 3) * 8}
          size={1.8}
          color="#a7f3d0"
          delay={index * 0.39}
        />
      ) : null
  }
}

/** 마을을 껐을 때: 원래 대시보드의 흰색 추세 그래프와 같은 모습 (장식 없음) */
const PLAIN_STYLE: TownStyle = {
  fill: ['rgba(255, 255, 255, 0.18)', 'rgba(255, 255, 255, 0.08)', 'rgba(255, 255, 255, 0)'],
  edge: 'rgba(255, 255, 255, 0.5)',
  edgeWidth: 2.5,
  spacing: Number.POSITIVE_INFINITY,
  decorate: () => null
}

/**
 * 마을 하늘 CSS 바탕 (카드 리사이즈·초기 마운트 직후에도 빈 틈이 비치지 않게 지형 SVG 뒤에 깐다).
 * 마을을 껐으면(null) 카드 본래 배경을 그대로 쓰도록 null
 */
export function TownSky({ town }: { town: TownDefinition | null }): React.JSX.Element | null {
  const sky = town ? TOWN_STYLES[town.id]?.sky : undefined
  if (!sky) return null
  return (
    <div
      aria-hidden="true"
      className="absolute inset-0"
      style={{ background: `linear-gradient(180deg, ${sky[0]} 0%, ${sky[1]} 52%, ${sky[2]} 100%)` }}
    />
  )
}

function TownTerrainView({
  town,
  terrain,
  className = 'absolute inset-0 h-full w-full',
  fitToBox = false
}: {
  /** null이면 원래 흰색 추세 그래프 모습 */
  town: TownDefinition | null
  terrain: Terrain
  className?: string
  /** true면 그림을 감싼 상자 크기에 맞춰 채운다 (설정의 마을 미리보기) */
  fitToBox?: boolean
}): React.JSX.Element {
  const style = town ? TOWN_STYLES[town.id] : PLAIN_STYLE
  const { points, area, heightAt } = terrain
  // 같은 화면에 마을을 여러 개 그려도(설정 미리보기) 그라데이션 id가 겹치지 않게 한다
  const idBase = `pet-town-${town?.id ?? 'plain'}-${useId().replace(/:/g, '')}`
  const skyId = `${idBase}-sky`
  const scrimId = `${idBase}-scrim`
  const gradientId = idBase
  const groundId = `${idBase}-ground`
  const shadeId = `${idBase}-shade`
  const groundClipId = `${idBase}-clip`
  const line = points
    .map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
    .join(' ')
  const fillPath = `${line} L${area.width} ${area.bottom} L0 ${area.bottom} Z`
  const top = Math.min(...points.map((p) => p.y))
  const decorations: React.ReactNode[] = []
  for (let x = style.spacing / 2, index = 0; x < area.width - 6; x += style.spacing, index += 1) {
    decorations.push(style.decorate(x, heightAt(x), index, heightAt))
  }
  const scene: Scene = { width: area.width, bottom: area.bottom, top, heightAt }
  const scrimStrength = !fitToBox && style.skyScrim ? style.skyScrim : 0
  return (
    <svg
      width="100%"
      height="100%"
      viewBox={`0 0 ${area.width} ${area.bottom}`}
      preserveAspectRatio={fitToBox ? 'xMidYMax slice' : 'none'}
      className={className}
      aria-hidden="true"
    >
      <defs>
        {style.sky && (
          <linearGradient
            id={skyId}
            x1="0"
            y1="0"
            x2="0"
            y2={area.bottom}
            gradientUnits="userSpaceOnUse"
          >
            <stop offset="0%" stopColor={style.sky[0]} />
            <stop offset="52%" stopColor={style.sky[1]} />
            <stop offset="100%" stopColor={style.sky[2]} />
          </linearGradient>
        )}
        {scrimStrength > 0 && (
          <linearGradient id={scrimId} x1="0" y1="0" x2="1" y2="0.15">
            <stop offset="0%" stopColor="#0f172a" stopOpacity={scrimStrength} />
            <stop offset="48%" stopColor="#0f172a" stopOpacity={scrimStrength * 0.45} />
            <stop offset="72%" stopColor="#0f172a" stopOpacity={0} />
          </linearGradient>
        )}
        <linearGradient
          id={gradientId}
          x1="0"
          y1={top}
          x2="0"
          y2={area.bottom}
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor={style.fill[0]} />
          <stop offset="38%" stopColor={style.fill[1]} />
          <stop offset="100%" stopColor={style.fill[2]} />
        </linearGradient>
        {town && (
          <clipPath id={groundClipId}>
            <path d={fillPath} />
          </clipPath>
        )}
        {style.ground && (
          <>
            <GroundPattern id={groundId} kind={style.ground} />
            {/* 지면 위 턱 바로 아래 옅은 음영과 바닥 아래쪽 깊은 음영으로 2.5D 입체감을 낸다 */}
            <linearGradient
              id={shadeId}
              x1="0"
              y1={top}
              x2="0"
              y2={area.bottom}
              gradientUnits="userSpaceOnUse"
            >
              <stop offset="0%" stopColor={style.fill[2]} stopOpacity={0.14} />
              <stop offset="22%" stopColor={style.fill[2]} stopOpacity={0.02} />
              <stop offset="100%" stopColor={style.fill[2]} stopOpacity={0.62} />
            </linearGradient>
          </>
        )}
      </defs>
      {style.sky && <rect width={area.width} height={area.bottom} fill={`url(#${skyId})`} />}
      {style.backdrop?.(scene)}
      {scrimStrength > 0 && (
        <rect width={area.width} height={area.bottom} fill={`url(#${scrimId})`} />
      )}
      {/* 마을 지면은 불투명하게 칠해 뒤 배경(궁전·큰 나무 아래쪽)을 가린다 */}
      <path d={fillPath} fill={`url(#${gradientId})`} opacity={town ? 1 : 0.92} />
      {style.ground && (
        <>
          <path d={fillPath} fill={`url(#${groundId})`} />
          <path d={fillPath} fill={`url(#${shadeId})`} />
        </>
      )}
      {/* 2.5D 지형 턱 아래 드리우는 그림자 (지면 안쪽에만 잘라 하늘로 번지지 않게) */}
      {town && (
        <g clipPath={`url(#${groundClipId})`}>
          <path
            d={line}
            fill="none"
            stroke="#0f172a"
            strokeOpacity={0.28}
            strokeWidth={(style.lip?.width ?? 3) + 4}
            strokeLinecap="round"
            strokeLinejoin="round"
            transform="translate(0 3.2)"
          />
          {style.lip && (
            <path
              d={line}
              fill="none"
              stroke={style.lip.color}
              strokeWidth={style.lip.width + 2}
              strokeLinecap="round"
              strokeLinejoin="round"
              transform="translate(0 1.4)"
            />
          )}
        </g>
      )}
      {style.lip && (
        <path
          d={line}
          fill="none"
          stroke={style.lip.color}
          strokeWidth={style.lip.width}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      )}
      <path
        d={line}
        fill="none"
        stroke={style.edge}
        strokeWidth={style.edgeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {decorations}
      {style.weather?.(scene)}
    </svg>
  )
}

/** 카드가 다시 그려져도 마을·지형이 같으면 다시 그리지 않는다 (장식·배경 SVG가 많다) */
export const TownTerrain = React.memo(TownTerrainView)
