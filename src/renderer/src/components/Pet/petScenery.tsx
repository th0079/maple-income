import React, { useId } from 'react'

/**
 * 마을 그림의 먼 배경·지면 무늬·날씨 (petTowns.tsx가 마을마다 골라 쓴다).
 * 좌표는 카드 크기(px) 그대로이고, 위치는 index로 정한 고정 난수라 렌더마다 바뀌지 않는다.
 */

/** 마을 그림 한 장의 크기와 지면 */
export interface Scene {
  width: number
  bottom: number
  /** 지면에서 가장 높은 곳 (y가 가장 작은 곳) */
  top: number
  heightAt: (x: number) => number
}

/** index·salt로 정해지는 0~1 난수 (렌더마다 같은 값) */
function seeded(index: number, salt: number): number {
  const value = Math.sin(index * 12.9898 + salt * 78.233) * 43758.5453
  return value - Math.floor(value)
}

/** from~to 비율(카드 폭) 사이에서 halfWidth 폭 안 지면 높낮이가 가장 작은 x (큰 건물이 비탈에 묻히지 않게) */
function flattestX(scene: Scene, from: number, to: number, halfWidth: number): number {
  let bestX = scene.width * from
  let bestSpread = Infinity
  for (let x = scene.width * from; x <= scene.width * to; x += 6) {
    let low = Infinity
    let high = -Infinity
    for (let dx = -halfWidth; dx <= halfWidth; dx += 4) {
      const y = scene.heightAt(x + dx)
      low = Math.min(low, y)
      high = Math.max(high, y)
    }
    if (high - low < bestSpread) {
      bestSpread = high - low
      bestX = x
    }
  }
  return bestX
}

/** left~right 사이에서 지면이 가장 높은 곳 (y가 가장 작은 곳) */
function highestGround(scene: Scene, left: number, right: number): number {
  let highest = Infinity
  for (let x = left; x <= right; x += 4) highest = Math.min(highest, scene.heightAt(x))
  return highest
}

/** left~right 사이에서 지면이 가장 낮은 곳 (건물 아래가 뜨지 않게 여기까지 내려 그리고, 지면이 앞을 덮는다) */
function lowestGround(scene: Scene, left: number, right: number): number {
  let lowest = -Infinity
  for (let x = left; x <= right; x += 4) lowest = Math.max(lowest, scene.heightAt(x))
  return lowest
}

// ─── 구름 ─────────────────────────────────────────────

function Cloud({
  x,
  y,
  scale,
  color
}: {
  x: number
  y: number
  scale: number
  color: string
}): React.JSX.Element {
  return (
    <g transform={`translate(${x.toFixed(1)} ${y.toFixed(1)}) scale(${scale.toFixed(2)})`}>
      <ellipse cx={0} cy={0} rx={22} ry={7} fill={color} />
      <circle cx={-8} cy={-5} r={8} fill={color} />
      <circle cx={5} cy={-8} r={10} fill={color} />
      <circle cx={15} cy={-3} r={6} fill={color} />
    </g>
  )
}

/** 하늘에 떠서 천천히 흘러가는 구름 (지면 위 하늘 칸에 맞춰 크기를 줄인다) */
export function Clouds({
  scene,
  color = '#ffffff',
  opacity = 0.55,
  density = 1
}: {
  scene: Scene
  color?: string
  opacity?: number
  /** 1이면 (제목 글자를 피한) 오른쪽 하늘 110px마다 한 개 */
  density?: number
}): React.JSX.Element | null {
  const sky = scene.top
  if (sky < 14) return null
  const scale = Math.min(1, sky / 70)
  // 왼쪽 위는 카드 제목·금액 글자 자리라 오른쪽 하늘에 띄운다
  const skyLeft = scene.width * 0.55
  const count = Math.max(1, Math.round(((scene.width - skyLeft) / 110) * density))
  return (
    <g opacity={opacity}>
      {Array.from({ length: count }, (_, index) => {
        const x =
          skyLeft + ((index + 0.3 + seeded(index, 1) * 0.6) / count) * (scene.width - skyLeft)
        const y = sky * (0.22 + seeded(index, 2) * 0.4)
        return (
          <g
            key={index}
            className="pet-cloud"
            style={{
              animationDuration: `${16 + seeded(index, 3) * 12}s`,
              animationDelay: `${-seeded(index, 4) * 20}s`
            }}
          >
            <Cloud x={x} y={y} scale={scale * (0.7 + seeded(index, 5) * 0.5)} color={color} />
          </g>
        )
      })}
    </g>
  )
}

// ─── 먼 배경 ──────────────────────────────────────────

/**
 * 엘리니아 중앙 마법 도서관 (메이플스토리 101000000 중앙 덩굴 나무집 재현, 카드 오른쪽 가장 평평한 곳):
 * 크림빛 둥근 2층 요정집에 노랑·초록 띠, 구리빛 기와 고깔 지붕과 휘감긴 덩굴, 아치형 룬 문·굴뚝·흔들다리
 */
export function GiantTree({ scene }: { scene: Scene }): React.JSX.Element {
  const probeHalf = Math.min(54, Math.round(scene.width * 0.16))
  const x = flattestX(scene, 0.62, 0.84, probeHalf)
  const ground = highestGround(scene, x - probeHalf, x + probeHalf) + 2
  const scale = fitScale(ground, 114, 1.04)
  const moundFoot = Math.max(
    8,
    (lowestGround(scene, x - probeHalf, x + probeHalf) + 6 - ground) / scale
  )
  return (
    <g transform={`translate(${x.toFixed(1)} ${ground.toFixed(1)}) scale(${scale.toFixed(3)})`}>
      {/* 아래쪽 이끼 낀 거목 뿌리 기둥 받침 */}
      <path
        d={`M-38 ${moundFoot} Q-26 2 -18 -8 H18 Q26 2 38 ${moundFoot} Z`}
        fill="#4f351c"
        stroke="#2f1e0e"
        strokeWidth={0.9}
      />
      <path
        d={`M-8 -4 Q-12 ${moundFoot * 0.5} -16 ${moundFoot} M8 -4 Q12 ${moundFoot * 0.5} 18 ${moundFoot}`}
        stroke="#362210"
        strokeWidth={1.6}
        fill="none"
      />
      {/* 나무집을 감싸는 푸른 이끼 잎사귀 받침 */}
      <ellipse cx={-22} cy={-8} rx={18} ry={8} fill="#15803d" />
      <ellipse cx={22} cy={-8} rx={18} ry={8} fill="#166534" />
      <ellipse cx={0} cy={-6} rx={28} ry={8} fill="#22c55e" />

      {/* 오른쪽으로 뻗은 짧은 출렁나무다리 */}
      <path
        d="M26 -16 Q39 -12 50 -15"
        fill="none"
        stroke="#78350f"
        strokeWidth={2.4}
        strokeLinecap="round"
      />
      <path
        d="M26 -23 Q39 -19 50 -22 M34 -21 V-15 M42 -20 V-14 M49 -22 V-12"
        fill="none"
        stroke="#b45309"
        strokeWidth={0.95}
      />

      {/* 왼쪽 작은 부속 요정 방 (크림 벽·기와 지붕) */}
      <path
        d="M-36 -24 Q-40 -36 -34 -46 H-16 V-24 Q-26 -20 -36 -24 Z"
        fill="#f5f0dc"
        stroke="#64604a"
        strokeWidth={0.85}
      />
      <rect
        x={-37}
        y={-35}
        width={21}
        height={2.5}
        rx={1}
        fill="#84cc16"
        stroke="#365314"
        strokeWidth={0.5}
      />
      <ellipse cx={-28} cy={-30} rx={3.6} ry={4.6} fill="#1e293b" />
      <path
        d="M-40 -45 L-28 -64 L-15 -45 Z"
        fill="#c26b26"
        stroke="#5c2d0c"
        strokeWidth={0.9}
        strokeLinejoin="round"
      />
      <path d="M-36 -51 H-19 M-33 -56 H-22" stroke="#7c3810" strokeWidth={0.8} />

      {/* 오른쪽 굴뚝 파이프 & 작은 부속 지붕 */}
      <path
        d="M16 -38 Q26 -42 29 -54 L35 -52 Q31 -36 18 -32 Z"
        fill="#64748b"
        stroke="#1e293b"
        strokeWidth={0.8}
      />
      <path d="M16 -16 V-32 L34 -24 V-16 Z" fill="#f5f0dc" stroke="#64604a" strokeWidth={0.8} />
      <path
        d="M16 -32 L26 -44 L37 -24 Z"
        fill="#b45309"
        stroke="#5c2d0c"
        strokeWidth={0.85}
        strokeLinejoin="round"
      />

      {/* 중앙 1층 둥근 마법 도서관 본채 */}
      <path
        d="M-22 -12 Q-24 -28 -20 -44 H20 Q24 -28 22 -12 Q0 -6 -22 -12 Z"
        fill="#f8f4e3"
        stroke="#5c5640"
        strokeWidth={0.95}
      />
      {/* 하단 파랑-노랑 장식 띠 */}
      <rect
        x={-23}
        y={-15}
        width={46}
        height={3.5}
        rx={1.5}
        fill="#facc15"
        stroke="#854d0e"
        strokeWidth={0.6}
      />
      <rect x={-21} y={-11.5} width={42} height={2.2} rx={1} fill="#3b82f6" />
      {/* 중앙 아치형 나무 문 + 룬 석판 + 덩굴 경첩 */}
      <path
        d="M-11 -13 V-31 Q0 -38 11 -31 V-13 Z"
        fill="#a16207"
        stroke="#451a03"
        strokeWidth={0.95}
      />
      <path d="M0 -34 V-13 M-5 -32 V-13 M5 -32 V-13" stroke="#713f12" strokeWidth={0.75} />
      <rect
        x={-9}
        y={-38}
        width={18}
        height={5}
        rx={1}
        fill="#d6d3c4"
        stroke="#57534e"
        strokeWidth={0.7}
      />
      <path d="M-5 -35.5 H-2 M0 -37 V-34 M3 -35.5 H6" stroke="#57534e" strokeWidth={0.8} />
      <path
        d="M-4 -23 Q-1 -26 -1 -20 M4 -23 Q1 -26 1 -20"
        stroke="#e2e8f0"
        strokeWidth={0.9}
        fill="none"
      />
      {/* 양옆 어두운 요정 창 */}
      <ellipse cx={-16} cy={-26} rx={2.6} ry={4} fill="#1e293b" />
      <ellipse cx={16} cy={-26} rx={2.6} ry={4} fill="#1e293b" />

      {/* 1층 구리빛 기와 지붕 처마 */}
      <path
        d="M-26 -42 Q-20 -58 0 -60 Q20 -58 26 -42 Q0 -45 -26 -42 Z"
        fill="#c26b26"
        stroke="#5c2d0c"
        strokeWidth={0.95}
        strokeLinejoin="round"
      />
      <path
        d="M-21 -47 Q0 -50 21 -47 M-17 -53 Q0 -55 17 -53"
        stroke="#7c3810"
        strokeWidth={0.8}
        fill="none"
      />

      {/* 2층 전망 원통 방 + 노랑·초록 띠 + 아치 창 3개 */}
      <path d="M-16 -58 V-74 H16 V-58 Z" fill="#f8f4e3" stroke="#5c5640" strokeWidth={0.9} />
      <rect
        x={-18}
        y={-61}
        width={36}
        height={3.2}
        rx={1.4}
        fill="#facc15"
        stroke="#854d0e"
        strokeWidth={0.6}
      />
      <rect x={-17} y={-58} width={34} height={2.4} fill="#22c55e" />
      {[-9, 0, 9].map((dx) => (
        <path
          key={dx}
          d={`M${dx - 2.6} -63 V-69 Q${dx} -73 ${dx + 2.6} -69 V-63 Z`}
          fill="#1e293b"
        />
      ))}

      {/* 꼭대기 둥근 기와 고깔 지붕 */}
      <path
        d="M-20 -73 Q-14 -96 0 -106 Q14 -96 20 -73 Q0 -76 -20 -73 Z"
        fill="#c26b26"
        stroke="#5c2d0c"
        strokeWidth={0.95}
        strokeLinejoin="round"
      />
      <path
        d="M-16 -80 Q0 -83 16 -80 M-12 -88 Q0 -91 12 -88 M-8 -96 Q0 -98 8 -96"
        stroke="#7c3810"
        strokeWidth={0.85}
        fill="none"
      />
      <circle cx={0} cy={-106.5} r={3.2} fill="#94a3b8" stroke="#334155" strokeWidth={0.75} />

      {/* 지붕과 벽을 휘감아 오르는 엘리니아 특유의 덩굴과 잎사귀 */}
      <path
        d="M-20 -18 Q-10 -34 12 -44 Q18 -54 -8 -70 Q-14 -82 8 -94"
        fill="none"
        stroke="#15803d"
        strokeWidth={2}
        strokeLinecap="round"
      />
      {[
        [-14, -26],
        [-2, -38],
        [12, -45],
        [4, -56],
        [-10, -70],
        [-6, -84],
        [6, -92]
      ].map(([lx, ly], idx) => (
        <ellipse
          key={idx}
          cx={lx}
          cy={ly}
          rx={3.4}
          ry={2}
          fill={idx % 2 === 0 ? '#4ade80' : '#22c55e'}
          stroke="#14532d"
          strokeWidth={0.5}
          transform={`rotate(${idx % 2 === 0 ? -25 : 25} ${lx} ${ly})`}
        />
      ))}
    </g>
  )
}

/**
 * 아리안트 사막 궁전·바자르 성문 (메이플스토리 260000000 사암 아치·천막과 배경 청록 양파돔 궁전 재현):
 * 사암 톱니 성곽 뒤로 청록빛 양파 돔·황금 초승달 첨탑 궁전이 솟고, 앞쪽에는 남색·적갈색 차양을 두른 사암 바자르 아치
 */
export function DesertPalace({ scene }: { scene: Scene }): React.JSX.Element {
  const ids = useId().replace(/:/g, '')
  const wallId = `pet-ar-wall-${ids}`
  const domeId = `pet-ar-dome-${ids}`
  const probeHalf = Math.min(54, Math.round(scene.width * 0.16))
  const x = flattestX(scene, 0.6, 0.84, probeHalf)
  const ground = highestGround(scene, x - probeHalf, x + probeHalf) + 2
  const scale = fitScale(ground, 108, 1.05)
  const moundFoot = Math.max(
    6,
    (lowestGround(scene, x - probeHalf, x + probeHalf) + 6 - ground) / scale
  )

  const minaret = (cx: number, topY: number, half: number): React.ReactNode => (
    <g key={cx}>
      <rect
        x={cx - half}
        y={topY}
        width={half * 2}
        height={-topY}
        fill={`url(#${wallId})`}
        stroke="#8f6330"
        strokeWidth={0.75}
      />
      <rect
        x={cx - half - 1.8}
        y={topY + 9}
        width={half * 2 + 3.6}
        height={2.6}
        rx={0.6}
        fill="#b88444"
        stroke="#7c5223"
        strokeWidth={0.55}
      />
      <path
        d={`M${cx - half - 1.2} ${topY} Q${cx - half - 2.6} ${topY - 7} ${cx} ${topY - 14} Q${cx + half + 2.6} ${topY - 7} ${cx + half + 1.2} ${topY} Z`}
        fill={`url(#${domeId})`}
        stroke="#0c4a6e"
        strokeWidth={0.75}
      />
      <path
        d={`M${cx} ${topY - 14} V${topY - 19}`}
        stroke="#eab308"
        strokeWidth={1.3}
        strokeLinecap="round"
      />
      <circle cx={cx} cy={topY - 19.8} r={1.3} fill="#fde047" />
    </g>
  )

  return (
    <g transform={`translate(${x.toFixed(1)} ${ground.toFixed(1)}) scale(${scale.toFixed(3)})`}>
      <defs>
        <linearGradient id={wallId} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="#f5dfb3" />
          <stop offset="65%" stopColor="#e3bd7d" />
          <stop offset="100%" stopColor="#c59452" />
        </linearGradient>
        <linearGradient id={domeId} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#7dd3fc" />
          <stop offset="48%" stopColor="#0284c7" />
          <stop offset="100%" stopColor="#075985" />
        </linearGradient>
      </defs>

      {/* 아래쪽 사막 모래 언덕 받침 */}
      <path d={`M-58 ${moundFoot} Q-52 3 -46 -2 H46 Q52 3 58 ${moundFoot} Z`} fill="#cfa86b" />

      {/* 뒤쪽 양옆 첨탑 (미나렛) */}
      {minaret(-42, -56, 3.8)}
      {minaret(44, -52, 3.6)}

      {/* 중앙 사암 궁전 성곽과 톱니 흉벽 */}
      <path
        d="M-50 0 V-28 H-45 V-32 H-40 V-28 H-34 V-32 H-29 V-28 H29 V-32 H34 V-28 H40 V-32 H45 V-28 H50 V0 Z"
        fill={`url(#${wallId})`}
        stroke="#8f6330"
        strokeWidth={0.85}
        strokeLinejoin="round"
      />

      {/* 중앙 본관 + 보조 양파 돔 둘 + 거대한 청록 양파 돔 */}
      <rect
        x={-24}
        y={-52}
        width={48}
        height={52}
        fill={`url(#${wallId})`}
        stroke="#8f6330"
        strokeWidth={0.9}
      />
      <rect
        x={-26}
        y={-55}
        width={52}
        height={4}
        rx={0.8}
        fill="#c89652"
        stroke="#7c5223"
        strokeWidth={0.7}
      />
      {/* 좌우 작은 양파 돔 */}
      {[-25, 25].map((dx) => (
        <g key={dx}>
          <path
            d={`M${dx - 8} -34 Q${dx - 11} -45 ${dx} -53 Q${dx + 11} -45 ${dx + 8} -34 Z`}
            fill={`url(#${domeId})`}
            stroke="#0c4a6e"
            strokeWidth={0.75}
          />
          <path d={`M${dx} -53 V-58`} stroke="#eab308" strokeWidth={1.1} />
        </g>
      ))}
      {/* 중앙 대 양파 돔 + 빛줄기 + 황금 초승달 첨탑 */}
      <path
        d="M-21 -54 Q-29 -73 -14 -84 Q-5 -90 0 -95 Q5 -90 14 -84 Q29 -73 21 -54 Z"
        fill={`url(#${domeId})`}
        stroke="#0c4a6e"
        strokeWidth={0.95}
        strokeLinejoin="round"
      />
      <path
        d="M-11 -58 Q-15 -74 -3 -86 M0 -56 V-91 M10 -58 Q14 -73 4 -85"
        fill="none"
        stroke="#bae6fd"
        strokeWidth={1.15}
        opacity={0.55}
        strokeLinecap="round"
      />
      <path d="M0 -95 V-105" stroke="#eab308" strokeWidth={1.6} strokeLinecap="round" />
      <path
        d="M1.2 -104.5 A3.5 3.5 0 1 0 1.2 -99.5 A2.6 2.6 0 1 1 1.2 -104.5 Z"
        fill="#fde047"
        stroke="#a16207"
        strokeWidth={0.45}
      />

      {/* 본관 무어풍 뾰족 아치 창문과 중앙 궁전 입구 */}
      {[-14, 0, 14].map((dx) => (
        <path
          key={dx}
          d={`M${dx - 3.6} -34 V-42 Q${dx - 3.6} -46.5 ${dx} -49 Q${dx + 3.6} -46.5 ${dx + 3.6} -42 V-34 Z`}
          fill="#6b3d16"
          stroke="#b88444"
          strokeWidth={0.6}
        />
      ))}
      <path
        d="M-10 0 V-16 Q-10 -24 0 -29 Q10 -24 10 -16 V0 Z"
        fill="#4a280d"
        stroke="#b88444"
        strokeWidth={0.95}
      />
      <path d="M-7 0 V-15 Q0 -23 7 -15 V0 Z" fill="#2c1607" />

      {/* 전경 오른쪽: 메이플 260000000 아리안트 사암 상점 (남색 차양 + 뾰족 아치 + 옥상 석판) */}
      <g transform="translate(30 0)">
        <rect
          x={-13}
          y={-28}
          width={26}
          height={28}
          fill="#ecd2a2"
          stroke="#8f6330"
          strokeWidth={0.85}
        />
        {/* 톱니 옥상 + 십자 사암 간판 */}
        <path
          d="M-15 -28 H15 V-32 H10 V-29 H5 V-32 H0 V-29 H-5 V-32 H-10 V-29 H-15 Z"
          fill="#f4dfb5"
          stroke="#8f6330"
          strokeWidth={0.75}
        />
        <rect
          x={-6}
          y={-40}
          width={12}
          height={9}
          rx={0.8}
          fill="#ecd2a2"
          stroke="#8f6330"
          strokeWidth={0.75}
        />
        <path d="M0 -38.2 V-32.8 M-2.8 -35.5 H2.8" stroke="#a17642" strokeWidth={1.6} />
        {/* 뾰족 출입구 */}
        <path
          d="M-6 0 V-13 Q-6 -19 0 -22 Q6 -19 6 -13 V0 Z"
          fill="#593214"
          stroke="#9e713a"
          strokeWidth={0.7}
        />
        {/* 드리운 남색 천막 차양 */}
        <path
          d="M-14 -26 L-21 -14 L-12 -13 L-9 -24 Z M10 -27 L20 -15 L12 -13 L7 -23 Z"
          fill="#284c82"
          stroke="#172e52"
          strokeWidth={0.75}
          strokeLinejoin="round"
        />
        <path
          d="M-18 -16 L-11 -24 M15 -16 L9 -24"
          stroke="#60a5fa"
          strokeWidth={0.7}
          opacity={0.45}
        />
      </g>

      {/* 전경 왼쪽: 사암 아치문과 붉은 줄무늬 천막 */}
      <g transform="translate(-34 0)">
        <path
          d="M-10 0 V-16 Q-10 -24 0 -25 Q10 -24 10 -16 V0 H5.5 V-14 Q5.5 -19 0 -19.5 Q-5.5 -19 -5.5 -14 V0 Z"
          fill="#e7c68c"
          stroke="#8f6330"
          strokeWidth={0.8}
        />
        <path
          d="M-12 -17 L-2 -24 L4 -16 L-8 -11 Z"
          fill="#b91c1c"
          stroke="#7f1d1d"
          strokeWidth={0.7}
          strokeLinejoin="round"
        />
        <path
          d="M-9 -16 L-2 -21 M-5 -14 L1 -18"
          stroke="#fde68a"
          strokeWidth={0.85}
          opacity={0.75}
        />
      </g>
    </g>
  )
}

/**
 * 루디브리엄 거대 자명종 시계탑 (메이플스토리 220000000 중앙 대표 랜드마크 재현):
 * 파란·연두 블록 기단과 빨간 미끄럼틀 입구 위에 거대한 빨간 자명종 시계 본체·노란 양쪽 종·청록 태엽 열쇠·옥상 깃발과 장난감 병정
 */
export function ToyCastle({ scene }: { scene: Scene }): React.JSX.Element {
  const ids = useId().replace(/:/g, '')
  const faceId = `pet-ld-face-${ids}`
  const bellId = `pet-ld-bell-${ids}`
  const probeHalf = Math.min(54, Math.round(scene.width * 0.16))
  const x = flattestX(scene, 0.6, 0.84, probeHalf)
  const ground = highestGround(scene, x - probeHalf, x + probeHalf) + 2
  const scale = fitScale(ground, 120, 1.04)
  const moundFoot = Math.max(
    6,
    (lowestGround(scene, x - probeHalf, x + probeHalf) + 6 - ground) / scale
  )

  return (
    <g transform={`translate(${x.toFixed(1)} ${ground.toFixed(1)}) scale(${scale.toFixed(3)})`}>
      <defs>
        <radialGradient id={faceId} cx="42%" cy="38%">
          <stop offset="0%" stopColor="#ffffff" />
          <stop offset="70%" stopColor="#bae6fd" />
          <stop offset="100%" stopColor="#60a5fa" />
        </radialGradient>
        <linearGradient id={bellId} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#fef08a" />
          <stop offset="50%" stopColor="#facc15" />
          <stop offset="100%" stopColor="#ca8a04" />
        </linearGradient>
      </defs>

      {/* 아래 노란 장난감 블록 받침 */}
      <path d={`M-48 ${moundFoot} L-44 -2 H44 L48 ${moundFoot} Z`} fill="#d6b344" />

      {/* 오른쪽 거대한 청회색 태엽 감는 열쇠 */}
      <g transform="translate(26 -58)">
        <rect
          x={-4}
          y={-3}
          width={15}
          height={6}
          rx={1.5}
          fill="#475569"
          stroke="#1e293b"
          strokeWidth={0.9}
        />
        <circle cx={14} cy={-7} r={7.2} fill="none" stroke="#334155" strokeWidth={3.6} />
        <circle cx={14} cy={-7} r={7.2} fill="none" stroke="#94a3b8" strokeWidth={1.1} />
        <circle cx={14} cy={7} r={7.2} fill="none" stroke="#334155" strokeWidth={3.6} />
        <circle cx={14} cy={7} r={7.2} fill="none" stroke="#94a3b8" strokeWidth={1.1} />
      </g>

      {/* 하단 파란 블록 기단 + 연두색 테라스 층 */}
      <rect
        x={-32}
        y={-24}
        width={60}
        height={24}
        rx={1.5}
        fill="#2563eb"
        stroke="#1e3a8a"
        strokeWidth={1}
      />
      <path d="M-32 -16 H28 M-32 -8 H28" stroke="#60a5fa" strokeWidth={0.85} opacity={0.55} />
      <rect
        x={-34}
        y={-34}
        width={64}
        height={11}
        rx={1.5}
        fill="#84cc16"
        stroke="#365314"
        strokeWidth={0.95}
      />
      {/* 테라스 흰색 난간 */}
      <path
        d="M-31 -34 V-40 H27 V-34 M-25 -40 V-34 M-18 -40 V-34 M12 -40 V-34 M19 -40 V-34"
        fill="none"
        stroke="#fef9c3"
        strokeWidth={1.1}
      />

      {/* 중앙 거대한 빨간 자명종 시계 본체 */}
      <path
        d="M-24 -34 L-26 -64 Q-26 -78 -12 -82 H12 Q26 -78 26 -64 L24 -34 Z"
        fill="#dc2626"
        stroke="#7f1d1d"
        strokeWidth={1.05}
      />
      {/* 본체 양옆 노란·파란 기둥 테두리와 작은 깃발 */}
      <rect
        x={-26}
        y={-60}
        width={6}
        height={24}
        rx={1}
        fill="#3b82f6"
        stroke="#1e3a8a"
        strokeWidth={0.75}
      />
      <rect
        x={20}
        y={-60}
        width={6}
        height={24}
        rx={1}
        fill="#3b82f6"
        stroke="#1e3a8a"
        strokeWidth={0.75}
      />
      <path d="M-21 -74 V-82 M21 -74 V-82" stroke="#1e293b" strokeWidth={0.9} />
      <path d="M-21 -82 L-14 -79.5 L-21 -77 Z" fill="#38bdf8" />
      <path d="M21 -82 L28 -79.5 L21 -77 Z" fill="#facc15" />

      {/* 양쪽 어깨에 기울어진 거대한 노란 자명종 종 두 개 */}
      <g transform="translate(-23 -76) rotate(-32)">
        <path
          d="M-13 2 Q-13 -12 0 -13 Q13 -12 13 2 Z"
          fill={`url(#${bellId})`}
          stroke="#854d0e"
          strokeWidth={0.95}
        />
        <ellipse cx={-4} cy={-6} rx={3.5} ry={2} fill="#ffffff" opacity={0.7} />
        <rect
          x={-2.5}
          y={-16}
          width={5}
          height={3.5}
          rx={1}
          fill="#94a3b8"
          stroke="#334155"
          strokeWidth={0.7}
        />
      </g>
      <g transform="translate(23 -76) rotate(32)">
        <path
          d="M-13 2 Q-13 -12 0 -13 Q13 -12 13 2 Z"
          fill={`url(#${bellId})`}
          stroke="#854d0e"
          strokeWidth={0.95}
        />
        <ellipse cx={-4} cy={-6} rx={3.5} ry={2} fill="#ffffff" opacity={0.7} />
        <rect
          x={-2.5}
          y={-16}
          width={5}
          height={3.5}
          rx={1}
          fill="#94a3b8"
          stroke="#334155"
          strokeWidth={0.7}
        />
      </g>

      {/* 중앙 거대한 황금 테두리 하늘색 시계판 */}
      <circle cx={0} cy={-58} r={14.5} fill="#eab308" stroke="#854d0e" strokeWidth={1} />
      <circle
        cx={0}
        cy={-58}
        r={11.5}
        fill={`url(#${faceId})`}
        stroke="#1e3a8a"
        strokeWidth={0.85}
      />
      {Array.from({ length: 12 }, (_, index) => {
        const angle = (index / 12) * Math.PI * 2
        return (
          <circle
            key={index}
            cx={Math.sin(angle) * 9.2}
            cy={-58 - Math.cos(angle) * 9.2}
            r={index % 3 === 0 ? 1.15 : 0.65}
            fill="#1e3a8a"
          />
        )
      })}
      {/* 시계 바늘 + 빨간 장난감 중앙 장식 */}
      <path
        d="M0 -58 V-66 M0 -58 L5.5 -55"
        stroke="#1e293b"
        strokeWidth={1.5}
        strokeLinecap="round"
      />
      <circle cx={0} cy={-58} r={3.4} fill="#dc2626" stroke="#fef08a" strokeWidth={0.8} />
      {/* 시계 아래 노란 열쇠구멍 기둥 */}
      <path d="M-7 -43 H7 L5 -34 H-5 Z" fill="#facc15" stroke="#854d0e" strokeWidth={0.75} />
      <circle cx={0} cy={-39} r={2.2} fill="#1e293b" />

      {/* 상단 노란 목 기둥 + 빨간 옥상 전망대 */}
      <rect
        x={-10}
        y={-92}
        width={20}
        height={11}
        fill="#facc15"
        stroke="#854d0e"
        strokeWidth={0.9}
      />
      <rect
        x={-26}
        y={-98}
        width={52}
        height={6.5}
        rx={1.5}
        fill="#dc2626"
        stroke="#7f1d1d"
        strokeWidth={0.95}
      />
      <path
        d="M-24 -98 V-103 H24 V-98 M-16 -103 V-98 M-8 -103 V-98 M8 -103 V-98 M16 -103 V-98"
        stroke="#f8fafc"
        strokeWidth={0.95}
        fill="none"
      />
      {/* 옥상 왼쪽 깃대 둘 */}
      <path d="M-22 -103 V-115 M-14 -103 V-115" stroke="#1e293b" strokeWidth={0.9} />
      <path d="M-22 -115 L-16 -113 L-22 -111 Z M-14 -115 L-8 -113 L-14 -111 Z" fill="#ef4444" />
      <path d="M-22 -110 L-17 -108.5 L-22 -107 Z M-14 -110 L-9 -108.5 L-14 -107 Z" fill="#2563eb" />
      {/* 옥상 중앙 초록 장난감 병정 / 공룡 탑상 */}
      <rect
        x={-6}
        y={-112}
        width={10}
        height={14}
        rx={2}
        fill="#65a30d"
        stroke="#365314"
        strokeWidth={0.85}
      />
      <rect
        x={-4}
        y={-114}
        width={6}
        height={3.5}
        rx={1}
        fill="#facc15"
        stroke="#854d0e"
        strokeWidth={0.65}
      />
      <rect x={-5} y={-105} width={8} height={6} fill="#3b82f6" />
      {/* 옥상 오른쪽 작은 태엽 로봇 부스 */}
      <rect
        x={9}
        y={-110}
        width={11}
        height={12}
        rx={2}
        fill="#475569"
        stroke="#1e293b"
        strokeWidth={0.8}
      />
      <rect x={11.5} y={-107} width={6} height={6} rx={1} fill="#fde047" />
      <path d="M14.5 -110 V-114" stroke="#eab308" strokeWidth={1.3} />
      <circle cx={12.5} cy={-115} r={1.8} fill="none" stroke="#eab308" strokeWidth={1} />
      <circle cx={16.5} cy={-115} r={1.8} fill="none" stroke="#eab308" strokeWidth={1} />

      {/* 앞쪽 왼쪽: 빨간 돔 출입구 + 빨간 미끄럼틀 */}
      <g transform="translate(-14 0)">
        <path
          d="M-16 -16 Q-14 -28 0 -29 Q14 -28 16 -16 Z"
          fill="#dc2626"
          stroke="#7f1d1d"
          strokeWidth={0.95}
        />
        <rect
          x={-13}
          y={-16}
          width={26}
          height={16}
          fill="#facc15"
          stroke="#854d0e"
          strokeWidth={0.85}
        />
        <path d="M-7 0 V-11 Q0 -17 7 -11 V0 Z" fill="#1e293b" />
        {/* 빨간 미끄럼틀 */}
        <path
          d="M-8 -8 L-15 1 H-4 L2 -8 Z"
          fill="#ef4444"
          stroke="#7f1d1d"
          strokeWidth={0.85}
          strokeLinejoin="round"
        />
        <path d="M-6 -7 L-11.5 0" stroke="#fca5a5" strokeWidth={1.2} />
      </g>

      {/* 앞쪽 오른쪽: 작은 빨간 돔 부속실 + 파란 간판 */}
      <g transform="translate(26 0)">
        <rect
          x={-11}
          y={-24}
          width={22}
          height={6}
          rx={1.5}
          fill="#0284c7"
          stroke="#0c4a6e"
          strokeWidth={0.8}
        />
        <path d="M-7 -21 H7" stroke="#bae6fd" strokeWidth={1.2} strokeLinecap="round" />
        <path
          d="M-12 -12 Q-10 -20 0 -21 Q10 -20 12 -12 Z"
          fill="#dc2626"
          stroke="#7f1d1d"
          strokeWidth={0.85}
        />
        <rect
          x={-10}
          y={-12}
          width={20}
          height={12}
          fill="#cbd5e1"
          stroke="#475569"
          strokeWidth={0.85}
        />
        <path d="M-5 0 V-8 Q0 -12 5 -8 V0 Z" fill="#1e293b" />
      </g>
    </g>
  )
}

// ─── 지면 무늬 ─────────────────────────────────────────

/**
 * 마을 지면 무늬 (메이플월드 마을 바닥 재질):
 * - cobble: 헤네시스 흰 자갈·이끼 · pastel-cobble: 오르비스 파스텔 모자이크 돌길 · temple-cobble: 시간의 신전 아치 돌바닥
 * - sandstone: 페리온 각진 적토 사암 · ice-rock: 엘나스 서리 낀 빙하 암석 · earth: 리프레 뿌리 얽힌 숲 흙바닥
 * - moss-earth: 엘리니아 이끼·나무뿌리 숲 땅
 * - red-bricks: 커닝시티 뒷골목 붉은 벽돌 · toy-bricks: 루디브리엄 입체 노란 장난감 블록
 * - stone-bricks: 무릉 고풍스러운 돌벽돌 · dark-bricks: 마가티아 어두운 돌길·배수구
 * - sand: 아리안트 바람결 사막 모래 · reef-rock: 아쿠아리움 청회색 암초 바위
 */
export type GroundKind =
  | 'cobble'
  | 'pastel-cobble'
  | 'temple-cobble'
  | 'sandstone'
  | 'ice-rock'
  | 'earth'
  | 'moss-earth'
  | 'red-bricks'
  | 'toy-bricks'
  | 'stone-bricks'
  | 'dark-bricks'
  | 'sand'
  | 'reef-rock'

type GroundSpec =
  | {
      type: 'bricks'
      colors: string[]
      mortar: string
      bevel: string
      width: number
      height: number
      /** 벽돌 윗면 반사광 투명도 (0이면 없음) */
      shine: number
      /** 루디브리엄 레고 블록 돌기 */
      studs?: boolean
      /** 마가티아 철제 하수구 배수판 */
      grate?: boolean
    }
  | {
      type: 'stones'
      colors: string[]
      mortar: string
      shade: string
      /** 돌 한 칸 크기 (px) */
      size: number
      angular: boolean
      /** 돌 사이사이 이끼·눈·꽃 점 색 */
      accent?: string
      /** 리프레 땅속 나무뿌리·작은 잎 무늬 */
      roots?: boolean
      /** 시간의 신전 돌다리 아치 그림자 */
      arches?: boolean
    }
  | { type: 'sand'; base: string; ridge: string; highlight: string; pebble: string }
  | { type: 'moss'; base: string; root: string; moss: string; glow: string }
  | { type: 'reef'; base: string; highlight: string; mid: string; pit: string; deep: string }

// 실제 메이플스토리 각 마을 바닥의 질감과 입체감을 살리되 펫·건물과 조화를 이루도록 정돈한다
const GROUND_SPECS: Record<GroundKind, GroundSpec> = {
  cobble: {
    type: 'stones',
    colors: ['#d4dde6', '#c8d3df', '#dee6ef', '#bfcbd8'],
    mortar: '#99a8b8',
    shade: '#7c8d9e',
    size: 11,
    angular: false,
    accent: '#4ade80'
  },
  'pastel-cobble': {
    type: 'stones',
    colors: ['#efe2cb', '#e4e8d2', '#f1d9d4', '#dbe4f0'],
    mortar: '#b8aa90',
    shade: '#9c8d72',
    size: 11,
    angular: false,
    accent: '#fef3c7'
  },
  'temple-cobble': {
    type: 'stones',
    colors: ['#f0ead9', '#e5ddc7', '#f7f3e6', '#dcd3ba'],
    mortar: '#bfb49b',
    shade: '#a3977d',
    size: 11,
    angular: false,
    arches: true
  },
  sandstone: {
    type: 'stones',
    colors: ['#d9a268', '#cc9257', '#e3b078', '#bf854c'],
    mortar: '#966335',
    shade: '#825228',
    size: 19,
    angular: true
  },
  'ice-rock': {
    type: 'stones',
    colors: ['#deebf7', '#d0e2f2', '#edf5fc', '#c2d7eb'],
    mortar: '#8faac7',
    shade: '#7c98b8',
    size: 13,
    angular: true,
    accent: '#ffffff'
  },
  earth: {
    type: 'stones',
    colors: ['#cca878', '#bd9766', '#d9b78a', '#b08b5a'],
    mortar: '#876840',
    shade: '#735733',
    size: 13,
    angular: false,
    roots: true
  },
  'moss-earth': {
    type: 'moss',
    base: '#3b8254',
    root: '#255939',
    moss: '#57a86c',
    glow: '#d9f99d'
  },
  'red-bricks': {
    type: 'bricks',
    colors: ['#965536', '#8a4c2f', '#a25f3e', '#7c4328'],
    mortar: '#4a2615',
    bevel: '#5c2f1b',
    width: 17,
    height: 8,
    shine: 0.14
  },
  'toy-bricks': {
    type: 'bricks',
    colors: ['#e8c13c', '#ddb430', '#f0cc4a', '#cfa426'],
    mortar: '#997214',
    bevel: '#b0841a',
    width: 22,
    height: 11,
    shine: 0.28,
    studs: true
  },
  'stone-bricks': {
    type: 'bricks',
    colors: ['#f0e8da', '#e5dccb', '#f7f1e6', '#dbd1be'],
    mortar: '#b8ac96',
    bevel: '#c4b8a3',
    width: 19,
    height: 8.5,
    shine: 0.2
  },
  'dark-bricks': {
    type: 'bricks',
    colors: ['#3c3a54', '#44425e', '#34324a', '#4a4866'],
    mortar: '#1f1d30',
    bevel: '#27253a',
    width: 18,
    height: 8.5,
    shine: 0.12,
    grate: true
  },
  sand: {
    type: 'sand',
    base: '#f5d489',
    ridge: '#dfb05a',
    highlight: '#fff6cf',
    pebble: '#c28d3e'
  },
  'reef-rock': {
    type: 'reef',
    base: '#5c72a1',
    highlight: '#7d95c7',
    mid: '#4e6391',
    pit: '#425580',
    deep: '#34456b'
  }
}

/** 엇갈려 쌓은 입체 벽돌 (윗면 빛·아랫면 음영 베벨, 선택적으로 레고 돌기·마가티아 배수구 포함) */
function brickTile(spec: Extract<GroundSpec, { type: 'bricks' }>): {
  width: number
  height: number
  body: React.ReactNode
} {
  const perRow = 4
  const { width: brickWidth, height: brickHeight } = spec
  const width = brickWidth * perRow
  const height = brickHeight * 2
  const body: React.ReactNode[] = [0, 1].flatMap((row) =>
    Array.from({ length: perRow + 1 }, (_, column) => {
      const x = column * brickWidth - (row === 1 ? brickWidth / 2 : 0)
      const y = row * brickHeight
      const bw = brickWidth - 1.2
      const bh = brickHeight - 1.2
      return (
        <g key={`${row}-${column}`}>
          <rect
            x={x + 0.6}
            y={y + 0.6}
            width={bw}
            height={bh}
            rx={Math.min(1.6, brickHeight / 4)}
            fill={spec.colors[(column + row * 3) % spec.colors.length]}
          />
          {/* 아랫면 입체 음영 베벨 */}
          <rect
            x={x + 1}
            y={y + brickHeight - 2.1}
            width={bw - 0.8}
            height={1.3}
            rx={0.5}
            fill={spec.bevel}
            opacity={0.55}
          />
          {spec.shine > 0 && (
            <rect
              x={x + 1.8}
              y={y + 1.3}
              width={brickWidth - 3.6}
              height={Math.max(1.1, brickHeight * 0.2)}
              rx={0.8}
              fill="#ffffff"
              opacity={spec.shine}
            />
          )}
          {spec.studs && (
            <>
              <ellipse
                cx={x + brickWidth * 0.3}
                cy={y + brickHeight * 0.56}
                rx={2.4}
                ry={1.5}
                fill={spec.bevel}
                opacity={0.42}
              />
              <ellipse
                cx={x + brickWidth * 0.3}
                cy={y + brickHeight * 0.5}
                rx={2.1}
                ry={1.2}
                fill="#fef9c3"
                opacity={0.34}
              />
              <ellipse
                cx={x + brickWidth * 0.72}
                cy={y + brickHeight * 0.56}
                rx={2.4}
                ry={1.5}
                fill={spec.bevel}
                opacity={0.42}
              />
              <ellipse
                cx={x + brickWidth * 0.72}
                cy={y + brickHeight * 0.5}
                rx={2.1}
                ry={1.2}
                fill="#fef9c3"
                opacity={0.34}
              />
            </>
          )}
        </g>
      )
    })
  )
  if (spec.grate) {
    // 마가티아 돌길 특유의 둥근 철제 하수구 배수판 실루엣
    body.push(
      <g key="grate" transform={`translate(${width * 0.5} ${height * 0.52})`} opacity={0.42}>
        <circle r={4.6} fill="#181626" stroke="#646285" strokeWidth={0.9} />
        <path d="M-3 -2 H3 M-3.6 0 H3.6 M-3 2 H3" stroke="#646285" strokeWidth={0.85} />
      </g>
    )
  }
  return { width, height, body }
}

/** 크기가 조금씩 다른 입체 돌바닥 (상하좌우 타일 경계 래핑 + 아래쪽 입체 음영) */
function stoneTile(spec: Extract<GroundSpec, { type: 'stones' }>): {
  width: number
  height: number
  body: React.ReactNode
} {
  const columns = 4
  const rows = 3
  const cell = spec.size
  const width = columns * cell
  const height = rows * cell
  const body: React.ReactNode[] = [
    <rect key="mortar" width={width} height={height} fill={spec.mortar} />
  ]
  for (let row = 0; row < rows; row += 1) {
    for (let column = 0; column < columns; column += 1) {
      const index = row * columns + column
      const cx =
        column * cell +
        cell / 2 +
        (row % 2 === 1 ? cell / 2 : 0) +
        (seeded(index, 3) - 0.5) * cell * 0.15
      const cy = row * cell + cell / 2 + (seeded(index, 5) - 0.5) * cell * 0.12
      const rx = cell * (0.4 + seeded(index, 7) * 0.08)
      const ry = cell * (0.36 + seeded(index, 11) * 0.06)
      const fill = spec.colors[Math.floor(seeded(index, 13) * spec.colors.length)]
      const shape = (dx: number, dy: number): React.ReactNode => {
        const px = cx + dx
        const py = cy + dy
        if (!spec.angular) {
          return (
            <g key={`${index}-${dx}-${dy}`}>
              <ellipse
                cx={px}
                cy={py + ry * 0.16}
                rx={rx}
                ry={ry * 0.94}
                fill={spec.shade}
                opacity={0.55}
              />
              <ellipse cx={px} cy={py} rx={rx} ry={ry} fill={fill} />
              <ellipse
                cx={px - rx * 0.22}
                cy={py - ry * 0.38}
                rx={rx * 0.45}
                ry={ry * 0.24}
                fill="#ffffff"
                opacity={0.36}
              />
            </g>
          )
        }
        const points = Array.from({ length: 6 }, (_, corner) => {
          const angle = (corner / 6) * Math.PI * 2 + seeded(index, 17) * 0.6
          const scale = 0.82 + seeded(index * 6 + corner, 19) * 0.22
          return `${(px + Math.cos(angle) * rx * scale).toFixed(2)},${(py + Math.sin(angle) * ry * scale * 1.05).toFixed(2)}`
        }).join(' ')
        return (
          <g key={`${index}-${dx}-${dy}`}>
            <polygon
              points={points}
              fill={spec.shade}
              opacity={0.55}
              transform="translate(0 1.2)"
            />
            <polygon points={points} fill={fill} />
            <path
              d={`M${px - rx * 0.55} ${py - ry * 0.35} L${px + rx * 0.2} ${py - ry * 0.6}`}
              stroke="#ffffff"
              strokeWidth={1.05}
              strokeLinecap="round"
              opacity={0.42}
            />
          </g>
        )
      }
      const padX = spec.angular ? rx * 1.1 : rx
      const padY = spec.angular ? ry * 1.1 + 1.2 : ry * 1.16
      const dxs = [0]
      if (cx + padX > width) dxs.push(-width)
      if (cx - padX < 0) dxs.push(width)
      const dys = [0]
      if (cy + padY > height) dys.push(-height)
      if (cy - padY < 0) dys.push(height)
      for (const dx of dxs) {
        for (const dy of dys) {
          body.push(shape(dx, dy))
        }
      }
      if (spec.accent && seeded(index, 23) > 0.66) {
        body.push(
          <circle
            key={`accent-${index}`}
            cx={(cx + rx * 0.85) % width}
            cy={(cy + ry * 0.72) % height}
            r={1.05}
            fill={spec.accent}
            opacity={0.82}
          />
        )
      }
    }
  }
  if (spec.roots) {
    // 리프레 240000000 흙바닥 속 구불구불한 나무뿌리와 작은 연잎 장식
    body.push(
      <g key="roots" opacity={0.55}>
        <path
          d={`M${width * 0.22} ${height * 0.15} Q${width * 0.3} ${height * 0.55} ${width * 0.18} ${height * 0.88} M${width * 0.26} ${height * 0.48} Q${width * 0.38} ${height * 0.6} ${width * 0.42} ${height * 0.76}`}
          fill="none"
          stroke="#6b4d2a"
          strokeWidth={1.8}
          strokeLinecap="round"
        />
        <ellipse
          cx={width * 0.72}
          cy={height * 0.28}
          rx={4.2}
          ry={2.2}
          fill="#84cc16"
          opacity={0.8}
        />
        <path
          d={`M${width * 0.68} ${height * 0.28} H${width * 0.76}`}
          stroke="#365314"
          strokeWidth={0.7}
        />
      </g>
    )
  }
  if (spec.arches) {
    // 시간의 신전 270000000 돌다리 하단의 아치형 석조 리브 음영
    body.push(
      <path
        key="arch"
        d={`M0 ${height} Q${width * 0.5} ${height * 0.36} ${width} ${height}`}
        fill="none"
        stroke="#9c9076"
        strokeWidth={1.5}
        opacity={0.34}
      />
    )
  }
  return { width, height, body }
}

/** 아리안트 바람결 사막 모래 능선 무늬 (가로 이음매 없음) */
function sandTile(spec: Extract<GroundSpec, { type: 'sand' }>): {
  width: number
  height: number
  body: React.ReactNode
} {
  const width = 64
  const height = 34
  const body: React.ReactNode[] = [
    <rect key="base" width={width} height={height} fill={spec.base} />,
    <path
      key="wave-1"
      d="M0 9 Q16 5 32 9 T64 9 V14 Q48 10 32 14 T0 14 Z"
      fill={spec.ridge}
      opacity={0.42}
    />,
    <path
      key="wave-1-hi"
      d="M0 8.6 Q16 4.6 32 8.6 T64 8.6"
      fill="none"
      stroke={spec.highlight}
      strokeWidth={1}
      opacity={0.62}
    />,
    <path
      key="wave-2"
      d="M0 25 Q16 21 32 25 T64 25 V30 Q48 26 32 30 T0 30 Z"
      fill={spec.ridge}
      opacity={0.36}
    />,
    <path
      key="wave-2-hi"
      d="M0 24.6 Q16 20.6 32 24.6 T64 24.6"
      fill="none"
      stroke={spec.highlight}
      strokeWidth={0.95}
      opacity={0.55}
    />,
    <ellipse key="p1" cx={14} cy={19} rx={2.2} ry={1.2} fill={spec.pebble} opacity={0.48} />,
    <ellipse key="p2" cx={47} cy={17} rx={2.6} ry={1.3} fill={spec.pebble} opacity={0.44} />,
    <ellipse key="p3" cx={28} cy={31} rx={1.8} ry={1} fill={spec.pebble} opacity={0.42} />
  ]
  return { width, height, body }
}

/** 엘리니아 이끼·나무뿌리 숲 지면 무늬 (가로 이음매 없음) */
function mossTile(spec: Extract<GroundSpec, { type: 'moss' }>): {
  width: number
  height: number
  body: React.ReactNode
} {
  const width = 64
  const height = 38
  const body: React.ReactNode[] = [
    <rect key="base" width={width} height={height} fill={spec.base} />,
    <path
      key="strata"
      d="M0 12 Q16 7 32 12 T64 12 V21 Q48 16 32 21 T0 21 Z"
      fill={spec.moss}
      opacity={0.42}
    />,
    <path
      key="root-1"
      d="M0 26 Q18 20 34 28 T64 26"
      fill="none"
      stroke={spec.root}
      strokeWidth={2.4}
      opacity={0.55}
    />,
    <path
      key="root-2"
      d="M12 6 Q24 14 20 24 M46 10 Q39 18 48 32"
      fill="none"
      stroke={spec.root}
      strokeWidth={1.6}
      strokeLinecap="round"
      opacity={0.45}
    />,
    <ellipse key="m1" cx={18} cy={14} rx={5.5} ry={2.6} fill={spec.moss} opacity={0.58} />,
    <ellipse key="m2" cx={50} cy={30} rx={6} ry={2.8} fill={spec.moss} opacity={0.52} />,
    <circle key="g1" cx={22} cy={11} r={1.1} fill={spec.glow} opacity={0.5} />,
    <circle key="g2" cx={54} cy={22} r={0.95} fill={spec.glow} opacity={0.45} />
  ]
  return { width, height, body }
}

/** 아쿠아리움 청회색 암초 바위 (배경·건물·펫이 돋보이도록 정돈된 입체 암초 + 수중 빛결) */
function reefRockTile(spec: Extract<GroundSpec, { type: 'reef' }>): {
  width: number
  height: number
  body: React.ReactNode
} {
  const width = 96
  const height = 56
  const pits: { cx: number; cy: number; sx: number; sy: number; rot: number }[] = [
    { cx: 18, cy: 14, sx: 1.05, sy: 0.9, rot: -10 },
    { cx: 64, cy: 12, sx: 1.15, sy: 0.95, rot: 8 },
    { cx: 40, cy: 36, sx: 1.1, sy: 0.92, rot: -6 },
    { cx: 86, cy: 40, sx: 0.95, sy: 0.85, rot: 12 }
  ]
  const body: React.ReactNode[] = [
    <rect key="base" width={width} height={height} fill={spec.base} />,
    <path
      key="facets"
      d="M0 20 Q24 16 48 21 T96 20 V30 Q72 26 48 31 T0 30 Z"
      fill={spec.mid}
      opacity={0.34}
    />,
    <path
      key="caustic"
      d="M0 8 Q24 4 48 8 T96 8 M0 46 Q24 42 48 46 T96 46"
      fill="none"
      stroke="#bae6fd"
      strokeWidth={0.9}
      opacity={0.18}
    />
  ]
  const renderPit = (
    pit: (typeof pits)[number],
    index: number,
    dx: number,
    dy: number
  ): React.ReactNode => (
    <g
      key={`pit-${index}-${dx}-${dy}`}
      transform={`translate(${pit.cx + dx} ${pit.cy + dy}) rotate(${pit.rot}) scale(${pit.sx} ${pit.sy})`}
    >
      <path
        d="M-7 -1.5 L-3.5 -4.8 L2.5 -4.5 L6.5 -1.4 L3 -2.2 L-3 -2.4 Z"
        fill={spec.highlight}
        opacity={0.5}
      />
      <path
        d="M-6.2 -1 L-3.2 -4.2 L2.2 -3.8 L5.8 -1 L4.4 3.2 L-0.8 4.4 L-5.2 2.8 Z"
        fill={spec.pit}
        opacity={0.75}
      />
      <path
        d="M-3.8 -0.4 L-1.6 -2.6 L1.8 -2.2 L3.4 -0.4 L2 2 L-1.2 2.6 L-3.4 1.4 Z"
        fill={spec.deep}
        opacity={0.68}
      />
    </g>
  )
  pits.forEach((pit, index) => {
    body.push(renderPit(pit, index, 0, 0))
    if (pit.cx + 10 > width) body.push(renderPit(pit, index, -width, 0))
    if (pit.cx - 10 < 0) body.push(renderPit(pit, index, width, 0))
    if (pit.cy + 8 > height) body.push(renderPit(pit, index, 0, -height))
    if (pit.cy - 8 < 0) body.push(renderPit(pit, index, 0, height))
  })
  return { width, height, body }
}

/** 재질마다 한 번만 만든 타일 (설정 화면이 마을 미리보기를 여러 개 그려도 다시 만들지 않는다) */
const GROUND_TILES = new Map<GroundKind, { width: number; height: number; body: React.ReactNode }>()

/** 마을 지면을 채우는 무늬 (pattern) */
export function GroundPattern({ id, kind }: { id: string; kind: GroundKind }): React.JSX.Element {
  const spec = GROUND_SPECS[kind]
  let tile = GROUND_TILES.get(kind)
  if (!tile) {
    tile =
      spec.type === 'bricks'
        ? brickTile(spec)
        : spec.type === 'stones'
          ? stoneTile(spec)
          : spec.type === 'reef'
            ? reefRockTile(spec)
            : spec.type === 'moss'
              ? mossTile(spec)
              : sandTile(spec)
    GROUND_TILES.set(kind, tile)
  }
  return (
    <pattern id={id} width={tile.width} height={tile.height} patternUnits="userSpaceOnUse">
      {spec.type === 'bricks' && (
        <rect width={tile.width} height={tile.height} fill={spec.mortar} />
      )}
      {tile.body}
    </pattern>
  )
}

// ─── 날씨 ─────────────────────────────────────────────

/**
 * 마을 날씨:
 * - petals: 헤네시스 꽃잎이 빙글빙글 내린다
 * - dust: 페리온 흙먼지가 바람에 날린다
 * - leaves: 엘리니아·리프레 나뭇잎이 빙글빙글 내린다
 * - snow: 엘나스 눈이 살랑이며 내린다
 * - bubbles: 루디브리엄 비눗방울·아쿠아리움 물거품이 지면에서 떠오른다
 */
export type WeatherKind = 'petals' | 'dust' | 'leaves' | 'snow' | 'bubbles'

type Motion = 'fall' | 'blow' | 'rise'

interface WeatherSpec {
  motion: Motion
  /** 1개당 카드 폭 (px) — 작을수록 많다 */
  every: number
  /** 지나가는 데 걸리는 시간 [최소, 최대] (초) */
  seconds: [number, number]
  /** 내려오며 빙글빙글 돈다 */
  spin?: boolean
  shape: (index: number) => React.ReactNode
}

const PETAL_COLORS = ['#fbcfe8', '#f9a8d4', '#ffffff', '#fecdd3']
const LEAF_COLORS = ['#4ade80', '#a3e635', '#facc15', '#22c55e']

const WEATHER: Record<WeatherKind, WeatherSpec> = {
  petals: {
    motion: 'fall',
    every: 42,
    seconds: [7, 11],
    spin: true,
    shape: (index) => (
      <ellipse rx={3.2} ry={1.7} fill={PETAL_COLORS[index % PETAL_COLORS.length]} opacity={0.9} />
    )
  },
  dust: {
    motion: 'blow',
    every: 29,
    seconds: [3.5, 6],
    shape: (index) =>
      index % 3 === 0 ? (
        <path d="M-14 0 Q0 -3 14 0" stroke="#ffedd5" strokeWidth={1.2} fill="none" opacity={0.5} />
      ) : (
        <circle r={1.1 + seeded(index, 21) * 1.4} fill="#fed7aa" opacity={0.8} />
      )
  },
  leaves: {
    motion: 'fall',
    every: 40,
    seconds: [8, 12],
    spin: true,
    shape: (index) => (
      <path
        d="M0 -3.5 Q3 -1 0 3.5 Q-3 -1 0 -3.5 Z M0 -3 V3"
        fill={LEAF_COLORS[index % LEAF_COLORS.length]}
        stroke="#166534"
        strokeWidth={0.4}
        opacity={0.9}
      />
    )
  },
  snow: {
    motion: 'fall',
    every: 16,
    seconds: [5, 10],
    shape: (index) => (
      <circle
        r={0.9 + seeded(index, 12) * 1.5}
        fill="#ffffff"
        opacity={0.55 + seeded(index, 13) * 0.4}
      />
    )
  },
  bubbles: {
    motion: 'rise',
    every: 46,
    seconds: [6, 10],
    shape: (index) => {
      const r = 2.2 + seeded(index, 24) * 2.8
      return (
        <g>
          <circle
            r={r}
            fill="#ffffff"
            fillOpacity={0.12}
            stroke="#ffffff"
            strokeOpacity={0.75}
            strokeWidth={0.8}
          />
          <circle cx={-r * 0.35} cy={-r * 0.35} r={r * 0.25} fill="#ffffff" opacity={0.8} />
        </g>
      )
    }
  }
}

/** 마을 날씨 알갱이들 (CSS 애니메이션으로 움직이고, 동작 줄이기면 숨긴다) */
export function Weather({ scene, kind }: { scene: Scene; kind: WeatherKind }): React.JSX.Element {
  const spec = WEATHER[kind]
  const count = Math.max(4, Math.round(scene.width / spec.every))
  // 지나가는 거리: 내리기·떠오르기는 카드 높이, 바람은 카드 폭
  const travel = spec.motion === 'blow' ? scene.width + 40 : scene.bottom + 12
  const [minSeconds, maxSeconds] = spec.seconds
  return (
    <g className="pet-weather" style={{ ['--travel' as string]: `${travel}px` }}>
      {Array.from({ length: count }, (_, index) => {
        const duration = minSeconds + seeded(index, 14) * (maxSeconds - minSeconds)
        let x: number
        let y: number
        if (spec.motion === 'fall') {
          x = seeded(index, 11) * scene.width
          y = -6
        } else if (spec.motion === 'rise') {
          // 지면에서 떠오른다
          x = seeded(index, 11) * scene.width
          y = scene.heightAt(x) + 4
        } else {
          // 바람: 카드 왼쪽 밖에서 출발해 하늘부터 지면까지 날린다
          x = -20
          const highest = scene.top * 0.3
          y = highest + seeded(index, 11) * (scene.bottom - 8 - highest)
        }
        return (
          <g
            key={index}
            className={`pet-weather-${spec.motion}`}
            style={{
              animationDuration: `${duration.toFixed(2)}s`,
              animationDelay: `${(-seeded(index, 15) * duration).toFixed(2)}s`
            }}
          >
            <g transform={`translate(${x.toFixed(1)} ${y.toFixed(1)})`}>
              <g
                className={spec.spin ? 'pet-weather-spin' : undefined}
                style={
                  spec.spin
                    ? { animationDuration: `${(1.6 + seeded(index, 16) * 2).toFixed(2)}s` }
                    : undefined
                }
              >
                {spec.shape(index)}
              </g>
            </g>
          </g>
        )
      })}
    </g>
  )
}

/**
 * 아리안트 태양: 카드 오른쪽 위 구석에서 햇살이 천천히 돌며 내리쬐고, 카드 전체에 따뜻한 빛이 번진다
 * (먼 배경 — 궁전·지면 뒤)
 */
export function BlazingSun({ scene }: { scene: Scene }): React.JSX.Element {
  const ids = useId().replace(/:/g, '')
  const glowId = `pet-sun-glow-${ids}`
  const beamId = `pet-sun-beam-${ids}`
  const cx = scene.width - 32
  const cy = Math.min(24, scene.top * 0.3)
  const radius = Math.max(9, Math.min(19, scene.top * 0.24))
  const rays = 14
  const beamAngles = [
    { angle: 2.02, halfSpread: 0.065, opacity: 0.82 },
    { angle: 2.26, halfSpread: 0.075, opacity: 0.95 },
    { angle: 2.5, halfSpread: 0.07, opacity: 0.85 },
    { angle: 2.74, halfSpread: 0.06, opacity: 0.68 }
  ]
  const beamLength = Math.hypot(scene.width, scene.bottom) * 0.9
  return (
    <g>
      <defs>
        <radialGradient
          id={glowId}
          cx={cx}
          cy={cy}
          r={Math.max(scene.width, scene.bottom) * 0.88}
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor="#ffffff" stopOpacity={0.68} />
          <stop offset="16%" stopColor="#fef08a" stopOpacity={0.5} />
          <stop offset="46%" stopColor="#fbbf24" stopOpacity={0.2} />
          <stop offset="100%" stopColor="#f59e0b" stopOpacity={0} />
        </radialGradient>
        <radialGradient
          id={beamId}
          cx={cx}
          cy={cy}
          r={beamLength * 0.62}
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor="#fffbeb" stopOpacity={0.44} />
          <stop offset="48%" stopColor="#fef08a" stopOpacity={0.18} />
          <stop offset="100%" stopColor="#fde047" stopOpacity={0} />
        </radialGradient>
      </defs>
      <rect x={0} y={0} width={scene.width} height={scene.bottom} fill={`url(#${glowId})`} />
      {/* 태양 중심에서 사막 위로 부채꼴로 쏟아지는 강렬한 햇살 기둥 */}
      {scene.width >= 200 &&
        beamAngles.map((beam, idx) => {
          const a1 = beam.angle - beam.halfSpread
          const a2 = beam.angle + beam.halfSpread
          const x1 = cx + Math.cos(a1) * beamLength
          const y1 = cy + Math.sin(a1) * beamLength
          const x2 = cx + Math.cos(a2) * beamLength
          const y2 = cy + Math.sin(a2) * beamLength
          return (
            <g key={idx} opacity={beam.opacity}>
              <path
                className="pet-ray"
                style={{ animationDelay: `${-idx * 1.5}s` }}
                d={`M${cx.toFixed(1)} ${cy.toFixed(1)} L${x1.toFixed(1)} ${y1.toFixed(1)} L${x2.toFixed(1)} ${y2.toFixed(1)} Z`}
                fill={`url(#${beamId})`}
              />
            </g>
          )
        })}
      <g transform={`translate(${cx} ${cy})`}>
        <circle r={radius * 2.1} fill="#fef9c3" opacity={0.24} />
        <g className="pet-sun-rays">
          {Array.from({ length: rays }, (_, index) => {
            const angle = (index / rays) * Math.PI * 2
            const inner = radius + 3.5
            const outer = radius + (index % 2 === 0 ? 19 : 11)
            const spread = Math.PI / rays / 2.2
            const point = (r: number, a: number): string =>
              `${(Math.cos(a) * r).toFixed(1)} ${(Math.sin(a) * r).toFixed(1)}`
            return (
              <path
                key={index}
                d={`M${point(inner, angle - spread)} L${point(outer, angle)} L${point(inner, angle + spread)} Z`}
                fill="#fef08a"
                opacity={0.92}
              />
            )
          })}
        </g>
        <circle className="pet-sun-core" r={radius + 5} fill="#fef9c3" opacity={0.45} />
        <circle r={radius} fill="#fde047" />
        <circle r={radius * 0.78} fill="#fef9c3" />
        <circle r={radius * 0.5} fill="#ffffff" opacity={0.9} />
      </g>
    </g>
  )
}

/** 아리안트 아지랑이: 뜨거운 지면 위로 물결 줄이 피어올랐다 사라진다 (날씨 — 동작 줄이기면 숨긴다) */
export function HeatHaze({ scene }: { scene: Scene }): React.JSX.Element {
  const count = Math.max(4, Math.round(scene.width / 40))
  return (
    <g className="pet-weather">
      {Array.from({ length: count }, (_, index) => {
        const x = ((index + 0.2 + seeded(index, 31) * 0.6) / count) * scene.width
        const y = scene.heightAt(x) - 6 - seeded(index, 32) * 10
        const length = 10 + seeded(index, 33) * 8
        const duration = 2.2 + seeded(index, 34) * 1.6
        return (
          <path
            key={index}
            className="pet-heat-haze"
            style={{
              animationDuration: `${duration.toFixed(2)}s`,
              animationDelay: `${(-seeded(index, 35) * duration).toFixed(2)}s`
            }}
            d={`M${(x - length / 2).toFixed(1)} ${y.toFixed(1)} q${(length / 4).toFixed(1)} -3 ${(length / 2).toFixed(1)} 0 t${(length / 2).toFixed(1)} 0`}
            stroke="#fff7ed"
            strokeWidth={1.2}
            strokeLinecap="round"
            fill="none"
          />
        )
      })}
    </g>
  )
}

/**
 * 아쿠아리움 물속 빛줄기: 카드 오른쪽 위에서 비스듬히 내려오는 옅은 빛 기둥이 천천히 밝아졌다 어두워진다
 * (제목 글자를 피해 오른쪽에만, 먼 배경)
 */
export function LightRays({
  scene,
  color = '#ecfeff',
  strength = 0.28
}: {
  scene: Scene
  /** 빛 색 (아쿠아리움 물빛, 리프레 숲 햇빛) */
  color?: string
  /** 위쪽 끝 불투명도 */
  strength?: number
}): React.JSX.Element {
  const id = `pet-rays-${useId().replace(/:/g, '')}`
  return (
    <g>
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity={strength} />
          <stop offset="100%" stopColor={color} stopOpacity={0} />
        </linearGradient>
      </defs>
      {[0.6, 0.74, 0.88].map((ratio, index) => {
        const x = scene.width * ratio
        const width = 7 + index * 4
        return (
          <path
            key={ratio}
            className="pet-ray"
            style={{ animationDelay: `${-index * 1.7}s` }}
            d={`M${x} 0 H${x + width} L${x + width - 18} ${scene.bottom} H${x - 24} Z`}
            fill={`url(#${id})`}
          />
        )
      })}
    </g>
  )
}

/**
 * 아쿠아리움 소라 껍데기 성 (메이플스토리 230000000 중앙 성 재현, 카드 오른쪽 가장 평평한 곳):
 * - 뒤에 흐릿하게 솟은 원경 소라 첨탑들 + 중앙·양옆 발광 구슬의 푸른 물빛 아우라
 * - 왼쪽 소라뿔 지붕 탑·돌고래 간판 가게·황금 사다리, 오른쪽 높은 소라 첨탑·파란 망루·걸이 등불
 * - 두 탑을 잇는 황금 난간 보라 아치 다리, 가운데 빛나는 큰 진주 구슬 탑
 * - 아래 돌계단과 왼쪽 아쿠아리움 동물원(분홍 아귀 장식) 아치 입구, 양옆 노랑·분홍 산호 나무
 */
export function ShellCastle({ scene }: { scene: Scene }): React.JSX.Element {
  const ids = useId().replace(/:/g, '')
  const orbGlowId = `pet-aq-orb-${ids}`
  const wallGradId = `pet-aq-wall-${ids}`
  const shellGradId = `pet-aq-shell-${ids}`
  const probeHalf = Math.min(56, Math.round(scene.width * 0.16))
  const x = flattestX(scene, 0.62, 0.84, probeHalf)
  const ground = highestGround(scene, x - probeHalf, x + probeHalf) + 2
  const scale = fitScale(ground, 118, 1.06)
  // 배율을 곱해도 성 밑동·계단이 가장 낮은 지면까지 닿아 뜨지 않게 한다
  const foot = (lowestGround(scene, x - probeHalf, x + probeHalf) + 6 - ground) / scale

  /** 보라·분홍 아치 창문 줄 */
  const pinkWindows = (
    cx: number,
    y: number,
    offsets: number[],
    w = 3.6,
    h = 5.4
  ): React.ReactNode =>
    offsets.map((dx) => (
      <path
        key={`${cx}-${y}-${dx}`}
        d={`M${cx + dx - w / 2} ${y} V${y - h * 0.55} Q${cx + dx} ${y - h * 1.15} ${cx + dx + w / 2} ${y - h * 0.55} V${y} Z`}
        fill="#ec4899"
        stroke="#9d174d"
        strokeWidth={0.45}
      />
    ))

  /** 하얀 조개 성벽 난간 (연보라 아치 난간대) */
  const railing = (left: number, right: number, y: number, count: number): React.ReactNode => (
    <g>
      <path
        d={`M${left} ${y} Q${(left + right) / 2} ${y - 2} ${right} ${y}`}
        fill="none"
        stroke="#c084fc"
        strokeWidth={1.1}
        strokeLinecap="round"
      />
      <path
        d={Array.from({ length: count }, (_, index) => {
          const px = left + ((index + 0.5) / count) * (right - left)
          return `M${px.toFixed(1)} ${y - 0.5} V${y + 3.2}`
        }).join(' ')}
        stroke="#a855f7"
        strokeWidth={0.75}
      />
    </g>
  )

  /** 물빛 발광 구슬 (중앙 진주 구슬·양옆 매달린 등불) */
  const lanternOrb = (cx: number, cy: number, r: number): React.ReactNode => (
    <g>
      <circle cx={cx} cy={cy} r={r * 3.1} fill={`url(#${orbGlowId})`} />
      <circle cx={cx} cy={cy} r={r} fill="#f0fdf4" stroke="#7dd3fc" strokeWidth={0.7} />
      <circle cx={cx - r * 0.25} cy={cy - r * 0.25} r={r * 0.4} fill="#ffffff" />
    </g>
  )

  /** 성 밑동을 감싸는 몽글몽글한 노랑·분홍 산호 나무 (작은 산호 방울 송이 여러 개로 겹침) */
  const baseCoralTree = (
    cx: number,
    cy: number,
    s: number,
    palette: { dark: string; mid: string; light: string; stem: string }
  ): React.ReactNode => (
    <g transform={`translate(${cx} ${cy}) scale(${s})`}>
      <path
        d="M0 1 V-11 M0 -5 L-5 -11 M0 -7 L5 -12 M-2 -9 L-4 -16 M2 -9 L4 -17 M0 -11 V-18"
        stroke={palette.stem}
        strokeWidth={1.35}
        strokeLinecap="round"
        fill="none"
      />
      {[
        [-7.5, -9, 2.7, palette.dark],
        [-4.5, -12, 2.9, palette.dark],
        [7.2, -8.5, 2.6, palette.dark],
        [4.8, -11.5, 2.8, palette.dark],
        [-6.2, -14.5, 2.7, palette.mid],
        [-2.2, -16.5, 3, palette.mid],
        [2.5, -16.8, 2.9, palette.mid],
        [6.2, -14, 2.6, palette.mid],
        [0, -19.8, 3.2, palette.mid],
        [-4, -18.5, 2.4, palette.mid],
        [4, -18.2, 2.3, palette.mid],
        [-6.8, -12, 1.5, palette.light],
        [-3, -15, 1.7, palette.light],
        [0.4, -21, 1.8, palette.light],
        [3.6, -16.5, 1.6, palette.light],
        [6, -12.5, 1.4, palette.light],
        [-1.2, -18, 1.2, '#ffffff']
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

  // 성이 비탈이나 좁은 미리보기에서도 공중에 뜨지 않게 아래쪽 암초 언덕 받침으로 자연스럽게 이어 준다
  const moundFoot = Math.max(6, foot)

  return (
    <g transform={`translate(${x.toFixed(1)} ${ground.toFixed(1)}) scale(${scale.toFixed(3)})`}>
      <defs>
        <radialGradient id={orbGlowId}>
          <stop offset="0%" stopColor="#ffffff" stopOpacity={0.95} />
          <stop offset="32%" stopColor="#a5f3fc" stopOpacity={0.75} />
          <stop offset="68%" stopColor="#60a5fa" stopOpacity={0.28} />
          <stop offset="100%" stopColor="#38bdf8" stopOpacity={0} />
        </radialGradient>
        <linearGradient id={wallGradId} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="#ffffff" />
          <stop offset="62%" stopColor="#e2e8f0" />
          <stop offset="100%" stopColor="#94a3b8" />
        </linearGradient>
        <linearGradient id={shellGradId} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#ede9fe" />
          <stop offset="46%" stopColor="#8b5cf6" />
          <stop offset="100%" stopColor="#4c1d95" />
        </linearGradient>
      </defs>

      {/* 성 전체 뒤로 번지는 푸른 바닷속 빛무리 */}
      <ellipse cx={2} cy={-56} rx={58} ry={46} fill={`url(#${orbGlowId})`} opacity={0.62} />

      {/* 성 아래 자연스러운 암초 언덕 받침 (비탈·작은 미리보기에서도 기둥이 늘어나지 않음) */}
      <path
        d={`M-60 ${moundFoot} Q-56 6 -48 -2 Q-26 -5 0 -4 Q26 -5 48 -2 Q56 6 60 ${moundFoot} Z`}
        fill="#6f82ad"
      />
      <path d="M-48 -2 Q-26 -5 0 -4 Q26 -5 48 -2" fill="none" stroke="#c8a258" strokeWidth={2.8} />
      {moundFoot > 14 && (
        <g fill="#5c6e99" opacity={0.45}>
          <ellipse cx={-24} cy={12} rx={6.5} ry={4} />
          <ellipse cx={12} cy={15} rx={7} ry={4.2} />
        </g>
      )}

      {/* 원경: 뒤쪽에 흐릿하게 솟은 작은 소라 첨탑들 (깊이감) */}
      <g opacity={0.44}>
        <path d="M-56 -56 L-53 -82 L-41 -82 L-38 -56 Z" fill="#c7d2fe" />
        <path d="M-58 -81 L-47 -98 L-37 -81 Z" fill="#a78bfa" />
        <path d="M-47 -98 L-45 -105 M-47 -95 L-52 -100" stroke="#c4b5fd" strokeWidth={1.1} />
        <path d="M-40 -66 L-36 -94 L-26 -94 L-23 -66 Z" fill="#bfdbfe" />
        <path d="M-38 -94 L-31 -108 L-24 -94 Z" fill="#93c5fd" />
        <path d="M40 -52 L48 -84 L58 -81 L52 -48 Z" fill="#bfdbfe" />
        <path d="M46 -83 L56 -97 L61 -80 Z" fill="#a5b4fc" />
        <path d="M51 -58 L62 -76 L70 -72 L60 -46 Z" fill="#c7d2fe" />
        <path d="M60 -75 L69 -86 L72 -71 Z" fill="#a78bfa" />
      </g>

      {/* 중앙 아래 2단 둥근 발코니 탑 + 빛나는 큰 중앙 진주 구슬 */}
      <g>
        <path
          d="M-13 2 L-14 -16 Q-18 -20 -18 -27 H14 Q14 -20 10 -16 L10 2 Z"
          fill={`url(#${wallGradId})`}
          stroke="#64748b"
          strokeWidth={0.8}
        />
        {pinkWindows(-2, -18.5, [-9, -1, 7], 3.8, 5.2)}
        {railing(-17.5, 13.5, -29.5, 7)}
        <path
          d="M-10 -27 Q-13 -32 -12 -39 H9 Q10 -32 7 -27 Z"
          fill={`url(#${wallGradId})`}
          stroke="#64748b"
          strokeWidth={0.75}
        />
        {pinkWindows(-1.5, -31.5, [-6.5, -1, 4.5], 3, 4.2)}
        {railing(-11.5, 8.5, -41.5, 5)}
        <rect
          x={-6.5}
          y={-44.5}
          width={10}
          height={4}
          rx={1.2}
          fill="#818cf8"
          stroke="#4338ca"
          strokeWidth={0.6}
        />
        <path d="M-9 -44.5 H6.5" stroke="#a855f7" strokeWidth={1.4} strokeLinecap="round" />
        <path d="M-1.5 -44.5 L-4 -49 L-1.5 -47 L1 -49 Z" fill="#c084fc" />
        {lanternOrb(-1.5, -53, 5.5)}
      </g>

      {/* 두 탑을 잇는 보라색 아치 구름다리 + 황금 덩굴 난간 */}
      <g>
        <path
          d="M-18 -64 Q2 -76 20 -68 V-61 Q2 -68 -18 -56 Z"
          fill="#7c3aed"
          stroke="#4c1d95"
          strokeWidth={0.8}
        />
        <path
          d="M-17 -62.5 Q2 -73.5 19 -66.5"
          fill="none"
          stroke="#c4b5fd"
          strokeWidth={1.6}
          strokeLinecap="round"
        />
        <path
          d="M-16 -65 Q-11 -71 -6 -68 Q-1 -74 5 -70 Q10 -75 16 -70"
          fill="none"
          stroke="#facc15"
          strokeWidth={1.5}
          strokeLinecap="round"
        />
        <path
          d="M-13 -66.5 q2 -3 4 0 M-3 -70 q2 -3 4 0 M7 -71.5 q2 -3 4 0"
          fill="none"
          stroke="#fef08a"
          strokeWidth={0.8}
          strokeLinecap="round"
        />
      </g>

      {/* 왼쪽 날개 탑 (돌고래 간판 가게·소용돌이 뿔 소라 지붕·왼쪽 발광 구슬) */}
      <g>
        <path
          d="M-36 -26 L-28 -42 L-16 -42 L-14 -24 L-22 -24 L-24 -30 L-32 -30 Z"
          fill="#94a3b8"
          stroke="#475569"
          strokeWidth={0.7}
        />
        <path
          d="M-38 -42 Q-42 -56 -39 -71 H-14 Q-11 -56 -17 -42 Z"
          fill={`url(#${wallGradId})`}
          stroke="#64748b"
          strokeWidth={0.8}
        />
        {pinkWindows(-26.5, -56, [-7, 0.5, 7.5], 3.5, 5.2)}
        {railing(-39, -15, -67.5, 6)}
        <path
          d="M-36 -67 V-78 Q-26 -83 -17 -78 V-67 Z"
          fill="#f8fafc"
          stroke="#64748b"
          strokeWidth={0.75}
        />
        <path d="M-29 -67 V-74 Q-26 -77.5 -23 -74 V-67 Z" fill="#334155" />

        {/* 왼쪽 아래 분홍 줄무늬 아치 상점 + 돌고래 간판 + 황금 사다리 */}
        <path
          d="M-47 -32 V-41 Q-40 -48 -30 -44 L-24 -38 V-32 Z"
          fill="#f5d0fe"
          stroke="#86198f"
          strokeWidth={0.8}
        />
        <path d="M-45 -32 V-39 Q-40 -43 -35 -39 V-32 Z" fill="#1e293b" />
        <path d="M-48 -32 H-24" stroke="#64748b" strokeWidth={1.6} strokeLinecap="round" />
        <path
          d="M-42 -31 V-23 M-37 -31 V-23 M-42 -28 H-37 M-42 -25 H-37"
          stroke="#facc15"
          strokeWidth={1}
          strokeLinecap="round"
        />
        <rect
          x={-45}
          y={-52}
          width={11}
          height={6}
          rx={2}
          fill="#f472b6"
          stroke="#831843"
          strokeWidth={0.6}
        />
        <path
          d="M-46 -49 Q-49 -53 -45 -54 M-33 -49 Q-30 -53 -34 -54"
          stroke="#38bdf8"
          strokeWidth={1.8}
          strokeLinecap="round"
          fill="none"
        />

        {/* 왼쪽 가시 소라 껍데기 지붕 + 왼쪽으로 굽어 말린 나팔 소라뿔 */}
        <path
          d="M-39 -75
             Q-48 -78 -51 -84
             Q-54 -89 -51 -94
             Q-48 -98 -44 -94
             Q-46 -92 -47 -89
             Q-44 -90 -40 -86
             L-36 -94 L-32 -93 L-27 -107 L-22 -94
             L-17 -96 L-18 -89
             Q-13 -85 -12 -79
             L-11 -75
             Q-24 -79 -39 -75 Z"
          fill={`url(#${shellGradId})`}
          stroke="#4c1d95"
          strokeWidth={0.85}
          strokeLinejoin="round"
        />
        {/* 말린 뿔 끝 소용돌이 & 소라 껍데기 마디 주름·가시 돌기 */}
        <path
          d="M-50 -93 Q-52 -96 -49 -97 Q-46 -97 -46 -94 M-44 -81 Q-30 -86 -14 -79 M-37 -87 Q-26 -93 -16 -86 M-32 -94 Q-26 -98 -21 -93"
          fill="none"
          stroke="#ede9fe"
          strokeWidth={1.1}
          strokeLinecap="round"
        />
        <circle cx={-34} cy={-84} r={1.3} fill="#ddd6fe" />
        <circle cx={-25} cy={-89} r={1.4} fill="#ddd6fe" />
        <circle cx={-19} cy={-83} r={1.2} fill="#c4b5fd" />
        {/* 왼쪽 소라뿔 아래 매달린 발광 구슬 */}
        <path d="M-49 -79 V-72" stroke="#475569" strokeWidth={0.7} />
        {lanternOrb(-49, -69, 3.2)}
      </g>

      {/* 오른쪽 높은 본탑 (다층 흰 조개탑·파란 망루·가장 높은 가시 소라 첨탑·붉은 휘장·걸이 등불) */}
      <g>
        <path
          d="M7 -67 L4 -82 H16 L18 -67 Z"
          fill={`url(#${wallGradId})`}
          stroke="#64748b"
          strokeWidth={0.7}
        />
        {pinkWindows(11, -72, [-3.5, 2], 2.4, 3.6)}
        <path
          d="M2 -82 Q0 -89 9 -98 Q17 -89 18 -82 Z"
          fill="#64748b"
          stroke="#334155"
          strokeWidth={0.75}
          strokeLinejoin="round"
        />
        <path
          d="M3 -85 Q10 -89 16 -85 M5 -90 Q10 -93 14 -90"
          stroke="#cbd5e1"
          strokeWidth={0.85}
          fill="none"
        />
        <ellipse
          cx={6}
          cy={-80}
          rx={3.6}
          ry={2.4}
          fill="#0284c7"
          stroke="#0c4a6e"
          strokeWidth={0.6}
        />
        <circle cx={4.8} cy={-80.2} r={0.7} fill="#ffffff" />
        <circle cx={7} cy={-80.2} r={0.7} fill="#ffffff" />

        {/* 본탑 하단·중단·상단 원통 층 */}
        <path
          d="M12 2 L13 -22 Q11 -34 15 -48 L17 -86 H37 L41 -44 Q43 -28 36 -18 L28 2 Z"
          fill={`url(#${wallGradId})`}
          stroke="#64748b"
          strokeWidth={0.85}
        />
        <path d="M13 -30 Q26 -35 40 -28" fill="none" stroke="#94a3b8" strokeWidth={1.3} />
        {railing(13, 39, -32.5, 6)}
        {pinkWindows(26, -37.5, [-9, -2.5, 4, 10], 3.2, 4.8)}
        {railing(14, 38, -48.5, 6)}
        {pinkWindows(26, -54, [-8, -1.5, 5], 3.2, 4.8)}
        {railing(16, 37, -64.5, 5)}
        {pinkWindows(26, -70, [-6.5, 0, 6], 2.8, 4.4)}
        {railing(17, 36, -79.5, 5)}

        {/* 가장 높은 중앙-오른쪽 가시 소라 껍데기 첨탑 (층층이 말린 나사형 소라) */}
        <path
          d="M14 -84
             Q12 -92 17 -96
             L14 -99 L20 -102
             Q20 -107 24 -109
             L27 -117
             L30 -109
             Q35 -107 35 -101
             L40 -99 L37 -94
             Q42 -90 39 -84
             Q27 -88 14 -84 Z"
          fill={`url(#${shellGradId})`}
          stroke="#4c1d95"
          strokeWidth={0.85}
          strokeLinejoin="round"
        />
        <path
          d="M16 -87 Q27 -93 38 -87 M18 -94 Q27 -100 36 -94 M21 -102 Q27 -106 33 -102"
          fill="none"
          stroke="#ede9fe"
          strokeWidth={1.15}
          strokeLinecap="round"
        />
        <circle cx={23} cy={-90} r={1.3} fill="#ddd6fe" />
        <circle cx={31} cy={-96} r={1.2} fill="#ddd6fe" />
        <circle cx={25} cy={-104} r={1} fill="#ede9fe" />

        {/* 오른쪽 작은 보라 가시 소라 탑 */}
        <path
          d="M39 -69 L45 -92 L53 -71 Z"
          fill="#9333ea"
          stroke="#4c1d95"
          strokeWidth={0.75}
          strokeLinejoin="round"
        />
        <path
          d="M41 -75 Q46 -78 51 -75 M43 -82 Q46 -84 49 -82"
          stroke="#f5d0fe"
          strokeWidth={0.9}
          fill="none"
        />

        {/* 오른쪽 외벽 빨강-금빛 간판 휘장 & 보라 톱니 바퀴 장식 */}
        <path
          d="M32 -59 Q40 -52 48 -58 L46 -51 Q40 -47 34 -52 Z"
          fill="#dc2626"
          stroke="#facc15"
          strokeWidth={1}
        />
        <rect
          x={37}
          y={-62}
          width={7}
          height={8}
          rx={1.5}
          fill="#be123c"
          stroke="#facc15"
          strokeWidth={0.85}
        />
        <circle cx={43} cy={-38} r={6.8} fill="#7e22ce" stroke="#3b0764" strokeWidth={0.9} />
        <circle cx={43} cy={-38} r={3.6} fill="#f472b6" />
        <path
          d="M43 -46 V-44 M43 -32 V-30 M35 -38 H37 M49 -38 H51 M37.5 -43.5 L39 -42 M47 -34 L48.5 -32.5 M48.5 -43.5 L47 -42 M39 -34 L37.5 -32.5"
          stroke="#c084fc"
          strokeWidth={1.4}
          strokeLinecap="round"
        />

        {/* 오른쪽 굽은 철제 고리에 매달린 발광 등불 구슬 */}
        <path
          d="M49 -39 Q57 -43 56 -35"
          fill="none"
          stroke="#1e3a5f"
          strokeWidth={1.1}
          strokeLinecap="round"
        />
        {lanternOrb(56, -30, 3.6)}

        {/* 본탑 아래 아치 출입문 */}
        <path
          d="M15 -14 V-22 Q19.5 -27 24 -22 V-14 Z"
          fill="#1e293b"
          stroke="#475569"
          strokeWidth={0.7}
        />
      </g>

      {/* 중앙 청회색 암초 돌계단 (본탑 문에서 지면으로 사선 하강) */}
      <g>
        <path
          d="M20 -16 L12 -15 L7 -10 L0 -8 L-5 -3 L-13 0 L-16 3 H22 L22 -12 Z"
          fill="#7d91bc"
          stroke="#334155"
          strokeWidth={0.85}
          strokeLinejoin="round"
        />
        <path
          d="M11 -14 H19 L17 -11 H9 Z M5 -9 H15 L13 -6 H3 Z M-2 -4 H11 L9 -1 H-4 Z M-9 0 H8 L6 3 H-11 Z"
          fill="#cbd5e1"
        />
        <path
          d="M9 -11 H17 M3 -6 H13 M-4 -1 H9 M-11 3 H6"
          stroke="#334155"
          strokeWidth={0.9}
          strokeLinecap="round"
        />
      </g>

      {/* 성 양옆을 감싸는 메이플 아쿠아리움 노랑·분홍 산호 나무 */}
      {baseCoralTree(-44, 0, 0.95, {
        dark: '#ca8a04',
        mid: '#facc15',
        light: '#fef9c3',
        stem: '#fef3c7'
      })}
      {baseCoralTree(-36, 0, 1.05, {
        dark: '#be185d',
        mid: '#f472b6',
        light: '#fce7f3',
        stem: '#fdf2f8'
      })}
      {baseCoralTree(34, 0, 1.05, {
        dark: '#be185d',
        mid: '#f472b6',
        light: '#fce7f3',
        stem: '#fdf2f8'
      })}
      {baseCoralTree(45, 0, 1, {
        dark: '#ca8a04',
        mid: '#facc15',
        light: '#fef9c3',
        stem: '#fef3c7'
      })}

      {/* 왼쪽 아래 아쿠아리움 동물원 아치 입구 (황금 문장 + 위쪽 분홍 아귀/초롱물고기 장식) */}
      <g transform="translate(-26 0)">
        <path
          d="M-13 2 V-12 Q-12 -21 0 -22 Q12 -21 13 -12 V2 H8 V-11 Q6 -16 0 -16 Q-6 -16 -8 -11 V2 Z"
          fill="#94a3b8"
          stroke="#334155"
          strokeWidth={0.8}
        />
        <path d="M-8 -11 Q0 -16 8 -11 V2 H-8 Z" fill="#1e293b" />
        <path
          d="M-3.5 -20 H3.5 L2.6 -14.5 L0 -13 L-2.6 -14.5 Z"
          fill="#facc15"
          stroke="#a16207"
          strokeWidth={0.7}
        />
        <ellipse
          cx={0}
          cy={-26}
          rx={6.5}
          ry={3.4}
          fill="#ec4899"
          stroke="#831843"
          strokeWidth={0.7}
        />
        <ellipse cx={0} cy={-24.6} rx={4.4} ry={1.4} fill="#fbcfe8" />
        <path
          d="M-4 -27.5 Q-6 -33 -10 -31"
          fill="none"
          stroke="#be185d"
          strokeWidth={0.9}
          strokeLinecap="round"
        />
        <circle cx={-10.5} cy={-30.5} r={2} fill="#fef08a" stroke="#facc15" strokeWidth={0.5} />
        <circle cx={-2.2} cy={-26.2} r={0.7} fill="#1f2937" />
        <circle cx={2.2} cy={-26.2} r={0.7} fill="#1f2937" />
        <circle cx={-9.5} cy={-18} r={2} fill="#38bdf8" stroke="#0369a1" strokeWidth={0.5} />
        <circle cx={9.5} cy={-18} r={2} fill="#38bdf8" stroke="#0369a1" strokeWidth={0.5} />
      </g>
    </g>
  )
}

/**
 * 아쿠아리움 배경 수중 요소 (메이플스토리 230000000):
 * 왼쪽 제목·금액 영역을 피하고 소라 성이 돋보이도록 발판·바다거북을 최소한으로만 띄운다
 */
export function AquariumFloaters({ scene }: { scene: Scene }): React.JSX.Element | null {
  if (scene.top < 42 || scene.width < 280) return null
  const probeHalf = Math.min(56, Math.round(scene.width * 0.16))
  const castleX = flattestX(scene, 0.62, 0.84, probeHalf)
  // 오른쪽 하늘(제목·금액 영역 밖)에만 배치하고 소라 성과 겹치지 않게 간격을 둔다
  const showRightPlat = castleX < scene.width * 0.75
  const rightPlatX = Math.min(scene.width - 26, scene.width * 0.92)
  const turtleX = showRightPlat
    ? Math.min(scene.width - 24, rightPlatX - 4)
    : Math.max(scene.width * 0.56, castleX - 96)

  /** 금빛 모래가 덮인 둥둥 떠 있는 청회색 암초 발판 */
  const reefPlatform = (cx: number, cy: number, half: number): React.ReactNode => (
    <g opacity={0.78}>
      <path
        d={`M${cx - half} ${cy}
            L${cx - half + 3} ${cy + 5.5}
            L${cx - half * 0.35} ${cy + 8}
            L${cx + half * 0.2} ${cy + 8.5}
            L${cx + half * 0.65} ${cy + 6.5}
            L${cx + half} ${cy + 1} Z`}
        fill="#6f82ad"
        stroke="#475982"
        strokeWidth={0.7}
        strokeLinejoin="round"
      />
      <path
        d={`M${cx - half - 0.8} ${cy} Q${cx} ${cy - 3} ${cx + half + 0.8} ${cy} Q${cx + half} ${cy + 2.5} ${cx} ${cy + 2} Q${cx - half} ${cy + 2.5} ${cx - half - 0.8} ${cy} Z`}
        fill="#d6b46b"
        stroke="#9a7938"
        strokeWidth={0.65}
      />
    </g>
  )

  /** 메이플스토리 아쿠아리움 초록 바다거북 (올리브 등껍질·노란 테두리·지느러미) */
  const seaTurtle = (
    cx: number,
    cy: number,
    dir: 1 | -1,
    scale: number,
    delay: number
  ): React.ReactNode => (
    <g
      className="pet-cloud"
      style={{
        animationDuration: `${18 + Math.abs(delay) * 1.4}s`,
        animationDelay: `${delay}s`
      }}
    >
      <g
        transform={`translate(${cx.toFixed(1)} ${cy.toFixed(1)}) scale(${(scale * dir).toFixed(2)} ${scale.toFixed(2)})`}
      >
        <path
          d="M-9 2 Q-13 3 -14 1 Q-11 -0.5 -8 0.5 Z"
          fill="#65a30d"
          stroke="#365314"
          strokeWidth={0.6}
        />
        <path d="M2 3 Q6 8 1 9 Q-2 6 0 2.5 Z" fill="#65a30d" stroke="#365314" strokeWidth={0.65} />
        <ellipse
          cx={10.5}
          cy={-0.5}
          rx={3.5}
          ry={2.4}
          fill="#84cc16"
          stroke="#365314"
          strokeWidth={0.65}
        />
        <circle cx={11.8} cy={-1} r={0.65} fill="#1f2937" />
        <ellipse
          cx={0}
          cy={2.6}
          rx={8.5}
          ry={2.1}
          fill="#fde047"
          stroke="#854d0e"
          strokeWidth={0.6}
        />
        <path
          d="M-9.5 1.8 Q-8.5 -5.8 0 -6.2 Q8.5 -5.8 9.5 1.8 Q0 3.2 -9.5 1.8 Z"
          fill="#4d7c0f"
          stroke="#1a2e05"
          strokeWidth={0.75}
        />
        <path
          d="M-6 -2 Q0 -5.2 6 -2 M-3 -5.2 L-4.5 1 M3 -5.2 L4.5 1"
          fill="none"
          stroke="#a3e635"
          strokeWidth={0.75}
          opacity={0.75}
        />
      </g>
    </g>
  )

  return (
    <g>
      {showRightPlat && reefPlatform(rightPlatX, scene.top * 0.48, 20)}
      {seaTurtle(turtleX, scene.top * 0.28, -1, 0.82, -7)}
    </g>
  )
}

/** 리프레 하늘을 천천히 나는 와이번 그림자 (지면 위 하늘 칸에 맞춰 크기를 줄인다) */
export function FlyingWyverns({ scene }: { scene: Scene }): React.JSX.Element | null {
  const sky = scene.top
  if (sky < 18) return null
  const skyLeft = scene.width * 0.55
  const count = 2
  return (
    <g opacity={0.5}>
      {Array.from({ length: count }, (_, index) => {
        const x =
          skyLeft + ((index + 0.35 + seeded(index, 31) * 0.4) / count) * (scene.width - skyLeft)
        const y = sky * (0.25 + seeded(index, 32) * 0.35)
        const scale = Math.min(1, sky / 60) * (0.8 + seeded(index, 33) * 0.4)
        return (
          <g
            key={index}
            className="pet-cloud"
            style={{
              animationDuration: `${22 + seeded(index, 34) * 10}s`,
              animationDelay: `${-seeded(index, 35) * 20}s`
            }}
          >
            <g transform={`translate(${x.toFixed(1)} ${y.toFixed(1)}) scale(${scale.toFixed(2)})`}>
              <path d="M-12 0 Q-6 -10 0 -1 Q6 -10 12 0 Q6 -3 0 2 Q-6 -3 -12 0 Z" fill="#134e4a" />
              <path
                d="M0 1 Q7 3 12 1 L15 -1"
                stroke="#134e4a"
                strokeWidth={1.5}
                fill="none"
                strokeLinecap="round"
              />
              <circle cx={-2} cy={0.5} r={2} fill="#134e4a" />
            </g>
          </g>
        )
      })}
    </g>
  )
}

/**
 * 무릉 도장 누각·판다 일주문 (메이플스토리 250000000 대표 랜드마크 재현):
 * 기암 바위와 분재 소나무 위에 세운 청회색 기와 2층 누각, 붉은 기둥·홍등, 앞쪽 판다 석상이 올라앉은 붉은 일주문
 */
export function Pagoda({ scene }: { scene: Scene }): React.JSX.Element {
  const ids = useId().replace(/:/g, '')
  const roofId = `pet-ml-roof-${ids}`
  const lanternId = `pet-ml-lantern-${ids}`
  const probeHalf = Math.min(54, Math.round(scene.width * 0.16))
  const x = flattestX(scene, 0.58, 0.82, probeHalf)
  const ground = highestGround(scene, x - probeHalf, x + probeHalf) + 2
  const scale = fitScale(ground, 114, 1.05)
  const moundFoot = Math.max(
    6,
    (lowestGround(scene, x - probeHalf, x + probeHalf) + 6 - ground) / scale
  )

  return (
    <g transform={`translate(${x.toFixed(1)} ${ground.toFixed(1)}) scale(${scale.toFixed(3)})`}>
      <defs>
        <linearGradient id={roofId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#64748b" />
          <stop offset="100%" stopColor="#334155" />
        </linearGradient>
        <radialGradient id={lanternId} cx="45%" cy="40%">
          <stop offset="0%" stopColor="#fef08a" />
          <stop offset="55%" stopColor="#f97316" />
          <stop offset="100%" stopColor="#b91c1c" />
        </radialGradient>
      </defs>

      {/* 아래 연한 돌벽돌 언덕 받침 */}
      <path d={`M-54 ${moundFoot} Q-50 3 -46 -2 H48 Q52 3 56 ${moundFoot} Z`} fill="#c6baa7" />

      {/* 뒤쪽 무릉 기암괴석 + 분재 소나무 */}
      <path
        d="M-50 0 L-46 -26 L-34 -32 L-28 -12 L-20 0 Z"
        fill="#d6cbb9"
        stroke="#78716c"
        strokeWidth={0.85}
        strokeLinejoin="round"
      />
      <path
        d="M-40 -28 Q-48 -42 -40 -54 M-42 -42 Q-52 -46 -58 -42 M-40 -48 Q-30 -54 -26 -48"
        fill="none"
        stroke="#713f12"
        strokeWidth={2.4}
        strokeLinecap="round"
      />
      <ellipse cx={-52} cy={-44} rx={10} ry={4.5} fill="#15803d" />
      <ellipse cx={-39} cy={-56} rx={12} ry={5} fill="#16a34a" />
      <ellipse cx={-27} cy={-49} rx={9} ry={4} fill="#22c55e" />

      {/* 중앙-왼쪽: 무릉 청회색 기와 2층 누각 (돌계단·붉은 기둥·치솟은 용마루 뿔·홍등) */}
      <g transform="translate(-14 0)">
        {/* 돌 기단과 중앙 계단 */}
        <path d="M-24 0 L-20 -18 H20 L24 0 Z" fill="#d6cbb9" stroke="#78716c" strokeWidth={0.85} />
        <path d="M-8 0 L-6 -18 H6 L8 0 Z" fill="#e7e5e4" stroke="#78716c" strokeWidth={0.75} />
        <path d="M-6.5 -14 H6.5 M-7 -10 H7 M-7.5 -6 H7.5" stroke="#a8a29e" strokeWidth={0.9} />

        {/* 1층 붉은 목조 누각 본체 */}
        <rect
          x={-18}
          y={-40}
          width={36}
          height={22}
          fill="#b91c1c"
          stroke="#7f1d1d"
          strokeWidth={0.9}
        />
        <rect x={-12} y={-36} width={24} height={18} fill="#7f1d1d" />
        <path
          d="M-6 -36 V-18 M0 -36 V-18 M6 -36 V-18 M-12 -27 H12"
          stroke="#fca5a5"
          strokeWidth={0.65}
          opacity={0.55}
        />
        <rect x={-6} y={-30} width={12} height={12} fill="#1c1917" />

        {/* 1층 치솟은 청회색 기와 처마 */}
        <path
          d="M-32 -39 Q-16 -44 0 -54 Q16 -44 32 -39 Q18 -34 0 -36 Q-18 -34 -32 -39 Z"
          fill={`url(#${roofId})`}
          stroke="#1e293b"
          strokeWidth={0.95}
          strokeLinejoin="round"
        />
        <path
          d="M-26 -40 Q0 -49 26 -40 M-18 -44 Q0 -51 18 -44"
          fill="none"
          stroke="#94a3b8"
          strokeWidth={0.9}
        />

        {/* 2층 작은 붉은 누각 + 황금 현판 */}
        <rect
          x={-12}
          y={-68}
          width={24}
          height={18}
          fill="#dc2626"
          stroke="#7f1d1d"
          strokeWidth={0.85}
        />
        <rect
          x={-6}
          y={-64}
          width={12}
          height={9}
          rx={1}
          fill="#fef08a"
          stroke="#a16207"
          strokeWidth={0.85}
        />
        <circle cx={0} cy={-59.5} r={2.4} fill="#dc2626" />

        {/* 2층 높이 치솟은 청회색 기와 지붕 + 황금 목조 뿔 용마루 */}
        <path
          d="M-24 -66 Q-12 -74 0 -86 Q12 -74 24 -66 Q12 -62 0 -64 Q-12 -62 -24 -66 Z"
          fill={`url(#${roofId})`}
          stroke="#1e293b"
          strokeWidth={0.95}
          strokeLinejoin="round"
        />
        <path d="M-19 -67 Q0 -79 19 -67" fill="none" stroke="#cbd5e1" strokeWidth={0.9} />
        {/* 무릉 특유의 위로 치솟은 황금빛 나무 장식 뿔 */}
        <path
          d="M-3 -84 L0 -106 L5 -84 Q1 -86 -3 -84 Z"
          fill="#d97706"
          stroke="#78350f"
          strokeWidth={0.85}
          strokeLinejoin="round"
        />
        <path
          d="M-20 -68 Q-26 -74 -25 -80 M20 -68 Q26 -74 25 -80"
          stroke="#d97706"
          strokeWidth={2}
          strokeLinecap="round"
          fill="none"
        />

        {/* 양쪽 처마에 매달린 붉은 주황 홍등 (등불) */}
        {[-25, 25].map((lx) => (
          <g key={lx}>
            <path d={`M${lx} -38 V-33`} stroke="#78350f" strokeWidth={0.8} />
            <ellipse
              cx={lx}
              cy={-27}
              rx={5.2}
              ry={6.5}
              fill={`url(#${lanternId})`}
              stroke="#7f1d1d"
              strokeWidth={0.75}
            />
            <path
              d={`M${lx - 2} -33 H${lx + 2} M${lx - 2} -21 H${lx + 2}`}
              stroke="#facc15"
              strokeWidth={1.2}
            />
            <path d={`M${lx} -20.5 V-16`} stroke="#facc15" strokeWidth={0.9} />
          </g>
        ))}
      </g>

      {/* 오른쪽 앞: 메이플 250000000 무릉 판다 석상 일주문 (붉은 문 + 청기와 + 양쪽 판다 석상) */}
      <g transform="translate(34 0)">
        <rect
          x={-16}
          y={-24}
          width={4.5}
          height={24}
          fill="#dc2626"
          stroke="#7f1d1d"
          strokeWidth={0.8}
        />
        <rect
          x={11.5}
          y={-24}
          width={4.5}
          height={24}
          fill="#dc2626"
          stroke="#7f1d1d"
          strokeWidth={0.8}
        />
        <rect
          x={-16}
          y={-24}
          width={32}
          height={6}
          fill="#b91c1c"
          stroke="#7f1d1d"
          strokeWidth={0.8}
        />
        <rect
          x={-6}
          y={-23}
          width={12}
          height={4}
          rx={0.6}
          fill="#fef08a"
          stroke="#92400e"
          strokeWidth={0.5}
        />
        {/* 일주문 청회색 기와 지붕 */}
        <path
          d="M-22 -24 Q0 -36 22 -24 Q0 -21 -22 -24 Z"
          fill={`url(#${roofId})`}
          stroke="#1e293b"
          strokeWidth={0.85}
          strokeLinejoin="round"
        />
        {/* 지붕 양옆 무릉 판다 석상 둘 */}
        {[-12, 12].map((px) => (
          <g key={px} transform={`translate(${px} -30)`}>
            <ellipse
              cx={0}
              cy={1}
              rx={4.5}
              ry={5}
              fill="#f1f5f9"
              stroke="#334155"
              strokeWidth={0.75}
            />
            <path d="M-4 0 Q0 3 4 0" stroke="#1e293b" strokeWidth={2.2} fill="none" />
            <circle cx={0} cy={-5.5} r={4} fill="#f8fafc" stroke="#334155" strokeWidth={0.75} />
            <circle cx={-3.2} cy={-8.8} r={1.6} fill="#1e293b" />
            <circle cx={3.2} cy={-8.8} r={1.6} fill="#1e293b" />
            <circle cx={-1.4} cy={-5.5} r={0.9} fill="#1e293b" />
            <circle cx={1.4} cy={-5.5} r={0.9} fill="#1e293b" />
          </g>
        ))}
      </g>
    </g>
  )
}

/**
 * 리프레 촌장 타타모의 나뭇잎 지붕 나무집 (메이플스토리 240000000 중앙 랜드마크 재현):
 * 푸른 이끼 언덕 위 굵은 나무 그루터기 집에 커다란 초록 잎사귀 모자 지붕·주황 처마·보라 꽃 잎 현관·소용돌이 가지와 덩굴 그네
 */
export function LeafreTreeHouse({ scene }: { scene: Scene }): React.JSX.Element {
  const probeHalf = Math.min(50, Math.round(scene.width * 0.15))
  const x = flattestX(scene, 0.64, 0.84, probeHalf)
  const ground = highestGround(scene, x - probeHalf, x + probeHalf) + 2
  const scale = fitScale(ground, 112, 1.05)
  const moundFoot = Math.max(
    6,
    (lowestGround(scene, x - probeHalf, x + probeHalf) + 6 - ground) / scale
  )

  return (
    <g transform={`translate(${x.toFixed(1)} ${ground.toFixed(1)}) scale(${scale.toFixed(3)})`}>
      {/* 이끼 잔디가 덮인 리프레 흙 언덕 받침 */}
      <path d={`M-48 ${moundFoot} Q-40 0 -28 -6 H28 Q40 0 48 ${moundFoot} Z`} fill="#9a7f5b" />
      <path
        d="M-36 -3 Q-28 -7 0 -6 Q28 -7 36 -3"
        fill="none"
        stroke="#65a30d"
        strokeWidth={4}
        strokeLinecap="round"
      />

      {/* 오른쪽으로 휘감겨 뻗은 소용돌이 가지 + 매달린 덩굴 그네 사다리 */}
      <path
        d="M14 -68 Q34 -74 44 -68 Q52 -64 49 -72 Q46 -77 41 -73"
        fill="none"
        stroke="#6b4c24"
        strokeWidth={3.6}
        strokeLinecap="round"
      />
      <path
        d="M15 -68 Q34 -73 43 -68"
        fill="none"
        stroke="#b89460"
        strokeWidth={1.3}
        strokeLinecap="round"
      />
      <path
        d="M32 -70 V-28 M40 -69 V-28 M31 -34 H41 M31 -43 H41 M31 -52 H41"
        stroke="#3f6212"
        strokeWidth={1.35}
        strokeLinecap="round"
        fill="none"
      />
      <rect
        x={28}
        y={-30}
        width={16}
        height={3}
        rx={1}
        fill="#854d0e"
        stroke="#451a03"
        strokeWidth={0.7}
      />

      {/* 굵은 나무 그루터기 본채와 뿌리 */}
      <path
        d="M-32 -2 Q-22 -14 -20 -34 L-17 -78 H17 L20 -34 Q22 -14 32 -2 Q0 2 -32 -2 Z"
        fill="#b89460"
        stroke="#5c3e1a"
        strokeWidth={1.05}
        strokeLinejoin="round"
      />
      {/* 나무결 음영 */}
      <path
        d="M-14 -8 Q-12 -32 -11 -66 M-2 -10 Q0 -34 -1 -68 M11 -10 Q13 -32 10 -66"
        stroke="#785830"
        strokeWidth={1.2}
        fill="none"
        opacity={0.6}
      />

      {/* 아래층 중앙 출입문 아치 + 나무 계단 + 초록 잎 차양과 보라 꽃 */}
      <path
        d="M-16 -4 V-22 Q-9 -31 -2 -22 V-4 Z"
        fill="#2e1c0b"
        stroke="#5c3e1a"
        strokeWidth={0.95}
      />
      <rect
        x={-19}
        y={-6}
        width={19}
        height={3}
        rx={0.8}
        fill="#8b693c"
        stroke="#4a3114"
        strokeWidth={0.65}
      />
      <rect
        x={-21}
        y={-3}
        width={22}
        height={3}
        rx={0.8}
        fill="#785830"
        stroke="#4a3114"
        strokeWidth={0.65}
      />
      {/* 현관 위 둥근 초록 큰 잎사귀 차양 */}
      <path
        d="M-24 -26 Q-14 -37 1 -28 Q-6 -18 -20 -19 Q-25 -21 -24 -26 Z"
        fill="#84cc16"
        stroke="#365314"
        strokeWidth={0.95}
        strokeLinejoin="round"
      />
      <path d="M-21 -25 Q-10 -29 -2 -26" stroke="#d9f99d" strokeWidth={1.1} fill="none" />
      {/* 잎 끝 보라색 꽃 */}
      <g transform="translate(-24 -22)">
        <circle cx={-2.5} cy={-1} r={2.2} fill="#c084fc" stroke="#6b21a8" strokeWidth={0.55} />
        <circle cx={1.8} cy={-2} r={2.2} fill="#a855f7" stroke="#6b21a8" strokeWidth={0.55} />
        <circle cx={0.5} cy={2} r={2.2} fill="#c084fc" stroke="#6b21a8" strokeWidth={0.55} />
        <circle cx={0} cy={-0.5} r={1.3} fill="#fde047" />
      </g>

      {/* 오른쪽 2층 작은 아치 창문 */}
      <path
        d="M5 -22 V-34 Q11 -40 16 -34 V-22 Z"
        fill="#2e1c0b"
        stroke="#5c3e1a"
        strokeWidth={0.9}
      />
      <rect x={4} y={-23} width={13} height={2.5} rx={0.6} fill="#785830" />

      {/* 중층 주황 테라코타 버섯/기와 처마 띠 + 이끼 잎 */}
      <path
        d="M-26 -48 Q-14 -59 0 -58 Q14 -59 26 -48 Q12 -51 0 -50 Q-12 -51 -26 -48 Z"
        fill="#ea580c"
        stroke="#7c2d12"
        strokeWidth={0.95}
        strokeLinejoin="round"
      />
      <path
        d="M-19 -52 Q0 -56 19 -52"
        stroke="#fdba74"
        strokeWidth={1.3}
        fill="none"
        opacity={0.75}
      />
      <ellipse cx={-12} cy={-55} rx={5.5} ry={3} fill="#65a30d" />
      <ellipse cx={14} cy={-54} rx={5} ry={2.8} fill="#84cc16" />

      {/* 위층 전망 나무 창문 */}
      <rect
        x={-7}
        y={-76}
        width={12}
        height={13}
        rx={1.5}
        fill="#2e1c0b"
        stroke="#5c3e1a"
        strokeWidth={0.95}
      />
      <path d="M-7 -71 H5" stroke="#84cc16" strokeWidth={2.2} />

      {/* 꼭대기 리프레 특유의 커다란 초록 잎사귀 모자 지붕 (4장 겹침) */}
      <path
        d="M-24 -76 Q-26 -95 -6 -98 Q-12 -82 -24 -76 Z"
        fill="#4d7c0f"
        stroke="#1a2e05"
        strokeWidth={0.9}
        strokeLinejoin="round"
      />
      <path
        d="M24 -76 Q26 -96 6 -98 Q12 -82 24 -76 Z"
        fill="#4d7c0f"
        stroke="#1a2e05"
        strokeWidth={0.9}
        strokeLinejoin="round"
      />
      <path
        d="M-16 -78 Q-18 -102 0 -106 Q16 -102 18 -78 Q2 -84 -16 -78 Z"
        fill="#84cc16"
        stroke="#365314"
        strokeWidth={1}
        strokeLinejoin="round"
      />
      <path
        d="M-2 -80 Q-4 -96 14 -94 Q24 -88 22 -72 Q10 -78 -2 -80 Z"
        fill="#65a30d"
        stroke="#365314"
        strokeWidth={0.95}
        strokeLinejoin="round"
      />
      {/* 잎맥 하이라이트 */}
      <path
        d="M0 -102 Q-2 -92 -4 -82 M10 -90 Q14 -84 16 -76"
        stroke="#d9f99d"
        strokeWidth={1.2}
        fill="none"
        strokeLinecap="round"
      />
    </g>
  )
}

/**
 * 무릉 먼 산 (구도를 잡은 배경):
 * - 먼 능선: 하나로 이어진 부드러운 연초록 실루엣 (왼쪽 카드 글자 자리는 낮게, 오른쪽으로 오른다)
 * - 주인공 봉우리: 카드 가운데~오른쪽에 높이가 다른 둥글고 길쭉한 봉우리 셋을 한데 모으고,
 *   왼쪽은 밝게·오른쪽은 어둡게 음영을 넣고 꼭대기에 작은 소나무를 올린다. 맨 앞 봉우리에서 폭포가 떨어진다
 * - 산자락 물안개가 지면과 이어 준다
 */
export function KarstPeaks({ scene }: { scene: Scene }): React.JSX.Element {
  const ids = useId().replace(/:/g, '')
  const mistId = `pet-mist-${ids}`
  const bottom = scene.bottom
  const sky = Math.max(30, scene.top)
  const width = scene.width

  // 먼 능선: 왼쪽 낮게 → 오른쪽 높게, 작은 언덕 여러 개를 하나로 잇는다
  const ridgePoints = Array.from({ length: 9 }, (_, index) => {
    const ratio = index / 8
    const y = sky - (sky * 0.25 + sky * 0.35 * ratio) * (0.8 + seeded(index, 81) * 0.3)
    return { x: width * ratio, y }
  })
  const ridge = ridgePoints
    .map((point, index) => {
      if (index === 0) return `M0 ${bottom} L0 ${point.y.toFixed(1)}`
      const prev = ridgePoints[index - 1]
      const cx = (prev.x + point.x) / 2
      const cy = Math.min(prev.y, point.y) - 10
      return `Q${cx.toFixed(1)} ${cy.toFixed(1)} ${point.x.toFixed(1)} ${point.y.toFixed(1)}`
    })
    .join(' ')

  /** 둥글고 길쭉한 봉우리 (가파른 옆면 + 둥근 꼭대기) */
  const peak = (cx: number, half: number, topY: number): string => {
    const shoulder = topY + (bottom - topY) * 0.3
    return `M${cx - half} ${bottom} C${cx - half * 1.02} ${shoulder} ${cx - half * 0.82} ${topY} ${cx} ${topY} C${cx + half * 0.82} ${topY} ${cx + half * 1.02} ${shoulder} ${cx + half} ${bottom} Z`
  }
  // 주인공 봉우리 셋: 뒤(가장 높음) → 앞 순서로 그린다
  const cluster = [
    { cx: width * 0.66, half: 38, topY: sky * 0.16, fill: '#52bd74' },
    { cx: width * 0.78, half: 30, topY: sky * 0.34, fill: '#5ec980' },
    { cx: width * 0.54, half: 28, topY: sky * 0.44, fill: '#6cd68e' }
  ]
  const fall = cluster[2]

  return (
    <g opacity={0.78}>
      <defs>
        <linearGradient id={mistId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#f8fffb" stopOpacity={0} />
          <stop offset="100%" stopColor="#ffffff" stopOpacity={0.82} />
        </linearGradient>
      </defs>
      {/* 먼 능선 */}
      <path d={`${ridge} L${width} ${bottom} Z`} fill="#d3f3dc" opacity={0.86} />
      {/* 주인공 봉우리 */}
      {cluster.map((item, index) => (
        <g key={index}>
          <path d={peak(item.cx, item.half, item.topY)} fill={item.fill} />
          {/* 오른쪽 그늘 */}
          <path
            d={`M${item.cx + item.half * 0.15} ${item.topY + 2} C${item.cx + item.half * 0.75} ${item.topY + 4} ${item.cx + item.half * 1.02} ${item.topY + (bottom - item.topY) * 0.3} ${item.cx + item.half} ${bottom} L${item.cx + item.half * 0.35} ${bottom} C${item.cx + item.half * 0.5} ${item.topY + (bottom - item.topY) * 0.4} ${item.cx + item.half * 0.35} ${item.topY + 12} ${item.cx + item.half * 0.15} ${item.topY + 2} Z`}
            fill="#1f7a44"
            opacity={0.16}
          />
          {/* 왼쪽 빛 */}
          <path
            d={`M${item.cx - item.half * 0.55} ${item.topY + 8} Q${item.cx - item.half * 0.25} ${item.topY + 1} ${item.cx + item.half * 0.1} ${item.topY + 3}`}
            stroke="#dcfce7"
            strokeWidth={3.2}
            strokeLinecap="round"
            fill="none"
            opacity={0.92}
          />
          {/* 꼭대기 작은 소나무 */}
          {[-0.3, 0.2].map((offset) => {
            const tx = item.cx + item.half * offset
            const ty = item.topY + 2
            return (
              <path
                key={offset}
                d={`M${tx} ${ty - 7} L${tx - 3.5} ${ty} H${tx + 3.5} Z`}
                fill="#1e7a46"
              />
            )
          })}
        </g>
      ))}
      {/* 폭포 (맨 앞 봉우리 옆면) — 물줄기와 아래 물보라 */}
      {bottom > fall.topY + 12 && (
        <rect
          x={fall.cx + fall.half * 0.3 - 3.5}
          y={fall.topY + 12}
          width={7}
          height={Math.max(0, bottom - fall.topY - 12)}
          rx={2}
          fill="#ffffff"
          opacity={0.95}
        />
      )}
      <path
        d={`M${fall.cx + fall.half * 0.3 - 1} ${Math.min(bottom, fall.topY + 16)} V${bottom} M${fall.cx + fall.half * 0.3 + 1.6} ${Math.min(bottom, fall.topY + 22)} V${bottom}`}
        stroke="#bae6fd"
        strokeWidth={0.9}
      />
      <ellipse
        cx={fall.cx + fall.half * 0.3}
        cy={sky + 2}
        rx={11}
        ry={4}
        fill="#ffffff"
        opacity={0.82}
      />
      {/* 산자락 물안개 + 수묵 운무 띠 */}
      <ellipse
        cx={width * 0.62}
        cy={sky - 14}
        rx={width * 0.24}
        ry={9}
        fill="#ffffff"
        opacity={0.54}
      />
      {bottom > sky - 10 && (
        <rect
          x={0}
          y={sky - 10}
          width={width}
          height={Math.max(0, bottom - (sky - 10))}
          fill={`url(#${mistId})`}
        />
      )}
      {/* 오른쪽 위 무릉 도원경 복숭아꽃 가지 */}
      {width >= 280 && (
        <g transform={`translate(${width} 10)`} opacity={0.92}>
          <path
            d="M4 -2 Q-18 4 -36 14 Q-48 20 -62 18 M-24 8 Q-32 18 -40 24 M-38 14 Q-44 6 -52 5"
            fill="none"
            stroke="#78492a"
            strokeWidth={2.2}
            strokeLinecap="round"
          />
          {[
            [-14, 4, 3.2],
            [-26, 9, 3.6],
            [-36, 15, 3.2],
            [-42, 23, 2.8],
            [-51, 6, 3],
            [-60, 18, 3.2]
          ].map(([bx, by, r], idx) => (
            <g key={idx}>
              <circle cx={bx} cy={by} r={r} fill={idx % 2 === 0 ? '#fbcfe8' : '#f9a8d4'} />
              <circle cx={bx} cy={by} r={r * 0.35} fill="#fef08a" />
            </g>
          ))}
        </g>
      )}
    </g>
  )
}

/**
 * 숲 실루엣: 둥근 나무 꼭대기가 겹친 나무 줄 (리프레). 왼쪽(카드 제목·금액 글자 자리)은 낮게,
 * 오른쪽으로 갈수록 높게 세운다. 뒷줄은 옅고 앞줄은 짙게 두 번 그려 깊이를 낸다
 */
export function ForestCanopy({
  scene,
  color,
  opacity,
  rise,
  salt
}: {
  scene: Scene
  color: string
  opacity: number
  /** 오른쪽 끝 나무 꼭대기가 지면 가장 높은 곳보다 올라가는 높이 */
  rise: number
  salt: number
}): React.JSX.Element {
  const step = 26
  const count = Math.ceil(scene.width / step) + 2
  return (
    <g opacity={opacity} fill={color}>
      {Array.from({ length: count }, (_, index) => {
        const x = (index - 0.5) * step + seeded(index, salt) * 10
        const ratio = Math.min(1, Math.max(0, x / scene.width))
        const lift = 0.35 + 0.65 * ratio
        const crownY = scene.top - rise * lift * (0.75 + seeded(index, salt + 1) * 0.4)
        const radius = 15 + seeded(index, salt + 2) * 9
        return (
          <g key={index}>
            <rect x={x - 3} y={crownY} width={6} height={Math.max(0, scene.bottom - crownY)} />
            <circle cx={x} cy={crownY} r={radius} />
            <circle cx={x - radius * 0.65} cy={crownY + radius * 0.45} r={radius * 0.72} />
            <circle cx={x + radius * 0.65} cy={crownY + radius * 0.4} r={radius * 0.75} />
            <rect
              x={x - radius * 1.3}
              y={crownY + radius * 0.4}
              width={radius * 2.6}
              height={Math.max(0, scene.bottom - crownY)}
            />
          </g>
        )
      })}
    </g>
  )
}

/**
 * 리프레 거대한 드래곤 알 둥지 (메이플스토리 240000000 상단 그루터기 둥지 재현):
 * 나무 그루터기 둥지 안에 앉은 하늘색 알과 하얀 소용돌이 무늬·은은한 빛무리
 */
export function GiantDragonEgg({ scene }: { scene: Scene }): React.JSX.Element {
  const ids = useId().replace(/:/g, '')
  const glowId = `pet-egg-glow-${ids}`
  const shellId = `pet-egg-shell-${ids}`
  const probeHalf = Math.min(28, Math.round(scene.width * 0.1))
  const x = flattestX(scene, 0.44, 0.54, probeHalf)
  const ground = highestGround(scene, x - probeHalf, x + probeHalf) + 2
  const scale = fitScale(ground, 84, 0.88)
  const moundFoot = Math.max(
    6,
    (lowestGround(scene, x - probeHalf, x + probeHalf) + 6 - ground) / scale
  )
  return (
    <g transform={`translate(${x.toFixed(1)} ${ground.toFixed(1)}) scale(${scale.toFixed(3)})`}>
      <defs>
        <radialGradient id={glowId}>
          <stop offset="0%" stopColor="#e0f2fe" stopOpacity={0.55} />
          <stop offset="100%" stopColor="#e0f2fe" stopOpacity={0} />
        </radialGradient>
        <linearGradient id={shellId} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#f8fbff" />
          <stop offset="48%" stopColor="#cfe7ff" />
          <stop offset="100%" stopColor="#7eb3f0" />
        </linearGradient>
      </defs>
      {/* 뒤로 퍼지는 빛 */}
      <circle cx={0} cy={-38} r={42} fill={`url(#${glowId})`} />
      {/* 그루터기 둥지 아래 흙 받침 */}
      <path d={`M-30 ${moundFoot} Q-26 2 -22 -3 H22 Q26 2 30 ${moundFoot} Z`} fill="#8b6f4b" />
      {/* 거대한 하늘색 드래곤 알 */}
      <path
        d="M-20 -18 C-21 -38 -13 -64 0 -65 C13 -64 21 -38 20 -18 C16 -8 -16 -8 -20 -18 Z"
        fill={`url(#${shellId})`}
        stroke="#5a82bd"
        strokeWidth={1.15}
      />
      {/* 하얀 소용돌이 무늬 */}
      <path
        d="M3 -36 a3.2 3.2 0 1 1 3.2 -3.2 a6.5 6.5 0 1 1 -6.5 -6.5 a10.2 10.2 0 1 1 -10.2 10.2"
        stroke="#ffffff"
        strokeWidth={2.3}
        fill="none"
        strokeLinecap="round"
        opacity={0.88}
      />
      <ellipse
        cx={-8}
        cy={-48}
        rx={3.4}
        ry={7.5}
        fill="#ffffff"
        opacity={0.68}
        transform="rotate(16 -8 -48)"
      />
      {/* 나무 그루터기 둥지 + 뾰족한 지지 막대 + 이끼 */}
      <path
        d="M-26 0 L-22 -18 L-15 -14 L-12 -22 L-4 -14 H4 L12 -22 L15 -14 L22 -18 L26 0 Z"
        fill="#a37e50"
        stroke="#5c3e1a"
        strokeWidth={1}
        strokeLinejoin="round"
      />
      <path
        d="M-18 -8 Q0 -3 18 -8 M-14 -14 Q0 -10 14 -14"
        stroke="#6b4c24"
        strokeWidth={1.1}
        fill="none"
      />
      <ellipse cx={-16} cy={-11} rx={5.5} ry={3} fill="#65a30d" />
      <ellipse cx={16} cy={-10} rx={5} ry={2.8} fill="#84cc16" />
    </g>
  )
}

/**
 * 헤네시스 원경·중경 초원 풍경 (메이플스토리 100000000):
 * 맑은 햇살 번짐 + 2단 초록 구릉 + 중경 언덕 위 아기자기한 작은 버섯집 실루엣·초원 나무 + 지평선 안개
 */
export function HenesysVista({ scene }: { scene: Scene }): React.JSX.Element {
  const ids = useId().replace(/:/g, '')
  const sunId = `pet-hn-sun-${ids}`
  const mistId = `pet-hn-mist-${ids}`
  const w = scene.width
  const b = scene.bottom
  const sky = Math.max(24, scene.top)
  const unit = Math.min(1, sky / 78)

  return (
    <g>
      <defs>
        <radialGradient id={sunId} cx="86%" cy="18%" r="42%">
          <stop offset="0%" stopColor="#fef9c3" stopOpacity={0.55} />
          <stop offset="50%" stopColor="#fde68a" stopOpacity={0.18} />
          <stop offset="100%" stopColor="#fde68a" stopOpacity={0} />
        </radialGradient>
        <linearGradient
          id={mistId}
          x1="0"
          y1={sky - 26}
          x2="0"
          y2={b}
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor="#e0f2fe" stopOpacity={0} />
          <stop offset="55%" stopColor="#ecfdf5" stopOpacity={0.34} />
          <stop offset="100%" stopColor="#ecfdf5" stopOpacity={0.55} />
        </linearGradient>
      </defs>
      {/* 오른쪽 위 따뜻한 봄 햇살 무리 */}
      <rect width={w} height={b} fill={`url(#${sunId})`} />

      {/* 원경: 연한 에메랄드빛 먼 산등성이 */}
      <path
        d={`M0 ${b} V${sky - 14 * unit} Q${w * 0.16} ${sky - 34 * unit} ${w * 0.34} ${sky - 16 * unit} T${w * 0.7} ${sky - 28 * unit} T${w} ${sky - 18 * unit} V${b} Z`}
        fill="#6bc48c"
        opacity={0.44}
      />

      {/* 중경: 입체감 있는 구릉 초원 + 멀리 보이는 작은 버섯 오두막과 나무 */}
      <path
        d={`M0 ${b} V${sky + 2} Q${w * 0.22} ${sky - 22 * unit} ${w * 0.45} ${sky - 2} T${w * 0.84} ${sky - 20 * unit} T${w} ${sky - 6 * unit} V${b} Z`}
        fill="#48a868"
        opacity={0.58}
      />
      {/* 중경 언덕 윗선 햇살 테두리 */}
      <path
        d={`M0 ${sky + 2} Q${w * 0.22} ${sky - 22 * unit} ${w * 0.45} ${sky - 2} T${w * 0.84} ${sky - 20 * unit} T${w} ${sky - 6 * unit}`}
        fill="none"
        stroke="#bef264"
        strokeWidth={1.3}
        opacity={0.52}
      />

      {/* 중경 언덕 위 원근감 있는 작은 버섯 오두막 & 둥근 나무 (넓은 카드에서 풍경 깊이 부여) */}
      {w >= 300 && (
        <g opacity={0.62}>
          {[
            { cx: w * 0.23, cy: sky - 10 * unit, s: 0.72, cap: '#fb923c' },
            { cx: w * 0.48, cy: sky - 4 * unit, s: 0.62, cap: '#facc15' },
            { cx: w * 0.87, cy: sky - 12 * unit, s: 0.68, cap: '#ef4444' }
          ].map(({ cx, cy, s, cap }) => (
            <g
              key={cx}
              transform={`translate(${cx.toFixed(1)} ${cy.toFixed(1)}) scale(${(s * unit).toFixed(2)})`}
            >
              <rect x={-6} y={-9} width={12} height={11} rx={2} fill="#fef3c7" />
              <path d="M-11 -8 Q0 -22 11 -8 Z" fill={cap} />
              <circle cx={-3} cy={-14} r={1.6} fill="#fef9c3" />
              <circle cx={4} cy={-12} r={1.3} fill="#fef9c3" />
              {/* 옆 작은 나무 */}
              <rect x={14} y={-8} width={2.4} height={10} fill="#78350f" />
              <circle cx={15.2} cy={-13} r={6} fill="#15803d" />
            </g>
          ))}
        </g>
      )}

      {/* 지평선 은은한 아침 안개 띠 (원경과 전경 분리) */}
      {b > sky - 26 && (
        <rect
          x={0}
          y={sky - 26}
          width={w}
          height={Math.max(0, b - (sky - 26))}
          fill={`url(#${mistId})`}
        />
      )}
    </g>
  )
}

/**
 * 페리온 황무지 고원 풍경 (메이플스토리 102000000):
 * 맑고 살짝 밝은 고원 햇살 무리 + 층층이 펼쳐진 황토빛 메사 고원 절벽(밝은 윗면·그늘 사면) + 야수 갈비뼈 화석 + 건조한 고원 안개
 */
export function PerionVista({ scene }: { scene: Scene }): React.JSX.Element {
  const ids = useId().replace(/:/g, '')
  const sunId = `pet-pr-dusk-${ids}`
  const hazeId = `pet-pr-haze-${ids}`
  const w = scene.width
  const b = scene.bottom
  const sky = Math.max(24, scene.top)
  const unit = Math.min(1, sky / 78)

  return (
    <g>
      <defs>
        <radialGradient id={sunId} cx="84%" cy="22%" r="52%">
          <stop offset="0%" stopColor="#fffbeb" stopOpacity={0.62} />
          <stop offset="45%" stopColor="#fde68a" stopOpacity={0.28} />
          <stop offset="100%" stopColor="#f59e0b" stopOpacity={0} />
        </radialGradient>
        <linearGradient
          id={hazeId}
          x1="0"
          y1={sky - 22}
          x2="0"
          y2={b}
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor="#fef3c7" stopOpacity={0} />
          <stop offset="100%" stopColor="#f6d8ad" stopOpacity={0.44} />
        </linearGradient>
      </defs>
      {/* 탁 트인 고원 햇살 무리 */}
      <rect width={w} height={b} fill={`url(#${sunId})`} />

      {/* 원경: 드넓게 이어지는 평탄한 페리온 황토 고원·메사 단층 */}
      <path
        d={`M0 ${b} V${sky - 14 * unit} L${w * 0.08} ${sky - 24 * unit} H${w * 0.24} L${w * 0.3} ${sky - 14 * unit} L${w * 0.38} ${sky - 34 * unit} H${w * 0.56} L${w * 0.62} ${sky - 18 * unit} L${w * 0.72} ${sky - 40 * unit} H${w * 0.9} L${w * 0.96} ${sky - 22 * unit} L${w} ${sky - 20 * unit} V${b} Z`}
        fill="#c28c5c"
        opacity={0.56}
      />
      {/* 원경 고원 평평한 상단 햇빛 띠 */}
      <path
        d={`M${w * 0.08} ${sky - 24 * unit} H${w * 0.24} M${w * 0.38} ${sky - 34 * unit} H${w * 0.56} M${w * 0.72} ${sky - 40 * unit} H${w * 0.9}`}
        stroke="#fef3c7"
        strokeWidth={1.3}
        opacity={0.52}
      />

      {/* 중경: 계단식 고원 단애(테라스) + 따뜻한 햇빛 면과 그늘 사면 */}
      <path
        d={`M0 ${b} V${sky + 2} L${w * 0.12} ${sky - 16 * unit} H${w * 0.22} L${w * 0.29} ${sky - 4 * unit} L${w * 0.39} ${sky - 22 * unit} H${w * 0.51} L${w * 0.58} ${sky - 6 * unit} L${w * 0.79} ${sky - 26 * unit} H${w * 0.91} L${w} ${sky - 10 * unit} V${b} Z`}
        fill="#cf945c"
        opacity={0.78}
      />
      {/* 중경 고원 오른쪽 그늘 사면 */}
      <path
        d={`M${w * 0.22} ${sky - 16 * unit} L${w * 0.29} ${sky - 4 * unit} V${b} H${w * 0.2} Z M${w * 0.51} ${sky - 22 * unit} L${w * 0.58} ${sky - 6 * unit} V${b} H${w * 0.49} Z M${w * 0.91} ${sky - 26 * unit} L${w} ${sky - 10 * unit} V${b} H${w * 0.89} Z`}
        fill="#91572b"
        opacity={0.34}
      />
      {/* 중경 고원 능선 햇살 하이라이트 */}
      <path
        d={`M${w * 0.12} ${sky - 16 * unit} H${w * 0.22} M${w * 0.39} ${sky - 22 * unit} H${w * 0.51} M${w * 0.79} ${sky - 26 * unit} H${w * 0.91}`}
        stroke="#fde68a"
        strokeWidth={1.5}
        opacity={0.62}
      />

      {/* 중경 거대 야수 갈비뼈 화석 실루엣 (고원 언덕 위에 박힌 페리온 상징) */}
      {w >= 300 && (
        <g
          transform={`translate(${(w * 0.44).toFixed(1)} ${(sky + 2 * unit).toFixed(1)}) scale(${(0.82 * unit).toFixed(2)})`}
          opacity={0.64}
        >
          {[-14, -5, 4, 13].map((rx) => (
            <path
              key={rx}
              d={`M${rx} 14 Q${rx - 5} -6 ${rx + 4} -15 Q${rx + 10} -17 ${rx + 8} -11`}
              fill="none"
              stroke="#fffbeb"
              strokeWidth={2.3}
              strokeLinecap="round"
            />
          ))}
        </g>
      )}

      {/* 고원 지평선 밝은 흙먼지 안개 */}
      {b > sky - 22 && (
        <rect
          x={0}
          y={sky - 22}
          width={w}
          height={Math.max(0, b - (sky - 22))}
          fill={`url(#${hazeId})`}
        />
      )}
    </g>
  )
}

/**
 * 엘리니아 울창한 햇살 숲 풍경 (메이플스토리 101000000):
 * 울창한 초록 숲 수관 사이로 쏟아지는 따뜻한 금빛 햇살 기둥 + 층층이 선 싱그러운 거목 줄기와 잎사귀 + 반짝이는 숲 햇살 가루
 */
export function ElliniaVista({ scene }: { scene: Scene }): React.JSX.Element {
  const ids = useId().replace(/:/g, '')
  const sunId = `pet-el-sun-${ids}`
  const rayId = `pet-el-ray-${ids}`
  const mistId = `pet-el-mist-${ids}`
  const w = scene.width
  const b = scene.bottom
  const sky = Math.max(24, scene.top)
  const unit = Math.min(1, sky / 78)

  return (
    <g>
      <defs>
        <radialGradient id={sunId} cx="64%" cy="6%" r="62%">
          <stop offset="0%" stopColor="#fefce8" stopOpacity={0.68} />
          <stop offset="42%" stopColor="#d9f99d" stopOpacity={0.28} />
          <stop offset="100%" stopColor="#4ade80" stopOpacity={0} />
        </radialGradient>
        <linearGradient id={rayId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#fefce8" stopOpacity={0.48} />
          <stop offset="52%" stopColor="#d9f99d" stopOpacity={0.22} />
          <stop offset="100%" stopColor="#86efac" stopOpacity={0} />
        </linearGradient>
        <linearGradient
          id={mistId}
          x1="0"
          y1={sky - 28}
          x2="0"
          y2={b}
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor="#ecfccb" stopOpacity={0} />
          <stop offset="100%" stopColor="#bef264" stopOpacity={0.26} />
        </linearGradient>
      </defs>

      {/* 숲 수관 너머로 번지는 따뜻한 햇빛 무리 */}
      <rect width={w} height={b} fill={`url(#${sunId})`} />

      {/* 원경: 연초록 햇살 안개 속 울창한 먼 숲 나무 줄기와 수관 */}
      <g fill="#2b8559" opacity={0.46}>
        {[0.12, 0.3, 0.52, 0.72, 0.88].map((ratio, idx) => {
          const tx = w * ratio
          const tw = (11 + (idx % 2) * 7) * Math.min(1, w / 420)
          return (
            <path
              key={ratio}
              d={`M${tx - tw * 0.7} 0 H${tx + tw * 0.7} Q${tx + tw * 0.6} ${b * 0.55} ${tx + tw * 1.15} ${b} H${tx - tw * 1.15} Q${tx - tw * 0.6} ${b * 0.55} ${tx - tw * 0.7} 0 Z`}
            />
          )
        })}
      </g>
      <path
        d={`M0 ${b} V${sky - 10 * unit} Q${w * 0.14} ${sky - 28 * unit} ${w * 0.3} ${sky - 14 * unit} Q${w * 0.46} ${sky - 30 * unit} ${w * 0.64} ${sky - 14 * unit} Q${w * 0.82} ${sky - 28 * unit} ${w} ${sky - 12 * unit} V${b} Z`}
        fill="#399962"
        opacity={0.42}
      />

      {/* 중경: 햇빛 받는 밝은 나무껍질의 거목 기둥 둘 */}
      <g opacity={0.72}>
        {[
          { cx: w * 0.45, tw: Math.max(7, w * 0.024) },
          { cx: w * 0.94, tw: Math.max(9, w * 0.032) }
        ].map(({ cx, tw }) => (
          <g key={cx}>
            <path
              d={`M${cx - tw * 0.8} 0 H${cx + tw * 0.8} Q${cx + tw * 0.7} ${b * 0.6} ${cx + tw * 1.35} ${b} H${cx - tw * 1.35} Q${cx - tw * 0.7} ${b * 0.6} ${cx - tw * 0.8} 0 Z`}
              fill="#326946"
            />
            <path
              d={`M${cx - tw * 0.65} 0 Q${cx - tw * 0.55} ${b * 0.6} ${cx - tw * 0.95} ${b} H${cx - tw * 0.15} Q${cx - tw * 0.1} ${b * 0.6} ${cx - tw * 0.2} 0 Z`}
              fill="#5cb074"
              opacity={0.72}
            />
          </g>
        ))}
      </g>

      {/* 울창한 나뭇잎 사이로 비스듬히 쏟아지는 따뜻한 햇살 기둥들 */}
      {[
        { ratio: 0.28, width: 12, delay: -0.6 },
        { ratio: 0.47, width: 18, delay: -2.1 },
        { ratio: 0.64, width: 22, delay: -3.4 },
        { ratio: 0.82, width: 15, delay: -1.4 }
      ].map(({ ratio, width, delay }) => {
        const rx = w * ratio
        const rw = width * Math.min(1, w / 420)
        return (
          <path
            key={ratio}
            className="pet-ray"
            style={{ animationDelay: `${delay}s` }}
            d={`M${rx} 0 H${rx + rw} L${rx + rw - 28} ${b} H${rx - 34} Z`}
            fill={`url(#${rayId})`}
          />
        )
      })}

      {/* 위쪽을 울창하게 드리운 2겹 밝은 초록·연두 숲 수관 (햇살 틈새가 보이게 배치) */}
      <g opacity={0.82}>
        {[
          { rx: 0.38, r: 16, fill: '#15803d' },
          { rx: 0.54, r: 22, fill: '#16a34a' },
          { rx: 0.69, r: 18, fill: '#22c55e' },
          { rx: 0.84, r: 24, fill: '#15803d' },
          { rx: 0.96, r: 20, fill: '#16a34a' }
        ].map(({ rx, r, fill }) => (
          <circle key={rx} cx={w * rx} cy={-5} r={r * Math.min(1, sky / 72)} fill={fill} />
        ))}
        {/* 햇살에 비쳐 연두빛으로 빛나는 잎사귀 가장자리 */}
        {[0.5, 0.67, 0.81].map((rx) => (
          <circle
            key={`hi-${rx}`}
            cx={w * rx}
            cy={4 * unit}
            r={9 * Math.min(1, sky / 72)}
            fill="#86efac"
            opacity={0.55}
          />
        ))}
      </g>

      {/* 햇살 기둥 속에 떠다니는 작은 금빛 숲 가루 */}
      {w >= 280 && (
        <g fill="#fef9c3">
          {[
            [0.36, 0.34, 1.3],
            [0.44, 0.52, 1.1],
            [0.57, 0.28, 1.5],
            [0.62, 0.48, 1.1],
            [0.76, 0.36, 1.3]
          ].map(([rx, ry, r], idx) => (
            <circle
              key={idx}
              className="pet-twinkle"
              style={{ animationDelay: `${idx * 0.52}s` }}
              cx={w * rx}
              cy={sky * ry}
              r={r * Math.max(0.65, unit)}
              opacity={0.78}
            />
          ))}
        </g>
      )}

      {/* 숲 바닥의 산뜻한 연두 햇살 안개 */}
      {b > sky - 28 && (
        <rect
          x={0}
          y={sky - 28}
          width={w}
          height={Math.max(0, b - (sky - 28))}
          fill={`url(#${mistId})`}
        />
      )}
    </g>
  )
}

/**
 * 엘나스 설산 빙하 풍경 (메이플스토리 211000000):
 * 차가운 겨울 하늘빛 + 2단 뾰족 설산(눈 덮인 빛면·청회색 그늘면) + 원경 침엽수 설림 + 눈보라 안개
 */
export function ElNathVista({ scene }: { scene: Scene }): React.JSX.Element {
  const ids = useId().replace(/:/g, '')
  const mistId = `pet-en-mist-${ids}`
  const sunGlowId = `pet-en-sun-${ids}`
  const w = scene.width
  const b = scene.bottom
  const sky = Math.max(24, scene.top)
  const unit = Math.min(1, sky / 78)

  return (
    <g>
      <defs>
        <radialGradient id={sunGlowId} cx="78%" cy="18%" r="52%">
          <stop offset="0%" stopColor="#ffffff" stopOpacity={0.5} />
          <stop offset="55%" stopColor="#e0f2fe" stopOpacity={0.2} />
          <stop offset="100%" stopColor="#bae6fd" stopOpacity={0} />
        </radialGradient>
        <linearGradient
          id={mistId}
          x1="0"
          y1={sky - 24}
          x2="0"
          y2={b}
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor="#f0f9ff" stopOpacity={0} />
          <stop offset="100%" stopColor="#ffffff" stopOpacity={0.62} />
        </linearGradient>
      </defs>

      {/* 맑은 겨울 햇살이 감도는 상공 빛무리 */}
      <rect x={0} y={0} width={w} height={b} fill={`url(#${sunGlowId})`} />

      {/* 원경: 화창한 설산 빙하 봉우리들 (좌측 글자 자리는 낮추고 중앙~우측으로 웅장하게 솟는다) */}
      <path
        d={`M0 ${b} V${sky - 6 * unit} L${w * 0.16} ${sky - 22 * unit} L${w * 0.28} ${sky - 10 * unit} L${w * 0.46} ${sky - 46 * unit} L${w * 0.62} ${sky - 18 * unit} L${w * 0.8} ${sky - 52 * unit} L${w * 0.94} ${sky - 22 * unit} L${w} ${sky - 28 * unit} V${b} Z`}
        fill="#a3ccf0"
        opacity={0.72}
      />
      {/* 원경 설산 눈 덮인 좌측 빛면 */}
      <path
        d={`M${w * 0.16} ${sky - 22 * unit} L${w * 0.1} ${sky - 12 * unit} L${w * 0.19} ${sky - 14 * unit} Z M${w * 0.46} ${sky - 46 * unit} L${w * 0.37} ${sky - 25 * unit} L${w * 0.5} ${sky - 29 * unit} Z M${w * 0.8} ${sky - 52 * unit} L${w * 0.71} ${sky - 28 * unit} L${w * 0.84} ${sky - 33 * unit} Z`}
        fill="#ffffff"
        opacity={0.88}
      />

      {/* 중경: 밝은 설벽 능선 + 눈 덮인 원경 전나무 줄 */}
      <path
        d={`M0 ${b} V${sky + 4} L${w * 0.23} ${sky - 12 * unit} L${w * 0.36} ${sky - 2 * unit} L${w * 0.56} ${sky - 26 * unit} L${w * 0.72} ${sky - 8 * unit} L${w * 0.92} ${sky - 34 * unit} L${w} ${sky - 24 * unit} V${b} Z`}
        fill="#82b4de"
        opacity={0.74}
      />
      <path
        d={`M${w * 0.23} ${sky - 12 * unit} L${w * 0.36} ${sky - 2 * unit} V${b} H${w * 0.25} Z M${w * 0.56} ${sky - 26 * unit} L${w * 0.72} ${sky - 8 * unit} V${b} H${w * 0.58} Z`}
        fill="#5b8db8"
        opacity={0.28}
      />
      <path
        d={`M${w * 0.46} ${sky - 14 * unit} L${w * 0.56} ${sky - 26 * unit} L${w * 0.61} ${sky - 19 * unit} M${w * 0.84} ${sky - 22 * unit} L${w * 0.92} ${sky - 34 * unit} L${w} ${sky - 24 * unit}`}
        fill="none"
        stroke="#ffffff"
        strokeWidth={1.8}
        opacity={0.9}
      />

      {/* 중경 눈 덮인 전나무 실루엣 */}
      {w >= 300 && (
        <g opacity={0.68}>
          {[0.18, 0.24, 0.48, 0.53, 0.91].map((ratio, idx) => {
            const tx = w * ratio
            const ty = sky - (6 + (idx % 2) * 5) * unit
            const h = (14 + (idx % 3) * 4) * unit
            return (
              <g key={ratio}>
                <path
                  d={`M${tx} ${ty - h} L${tx - h * 0.42} ${ty + 4} H${tx + h * 0.42} Z`}
                  fill="#2f705c"
                />
                <path
                  d={`M${tx} ${ty - h} L${tx - h * 0.2} ${ty - h * 0.45} H${tx + h * 0.2} Z`}
                  fill="#ffffff"
                />
              </g>
            )
          })}
        </g>
      )}

      {/* 환한 눈안개 */}
      {b > sky - 24 && (
        <rect
          x={0}
          y={sky - 24}
          width={w}
          height={Math.max(0, b - (sky - 24))}
          fill={`url(#${mistId})`}
        />
      )}
    </g>
  )
}

/**
 * 아리안트 니할 사막 풍경 (메이플스토리 260000000):
 * 작열하는 태양 아래 겹겹이 빛나는 황금 모래 언덕 + 아지랑이 너머 원경 사암 궁전 돔·사막 아치 실루엣
 */
export function AriantVista({ scene }: { scene: Scene }): React.JSX.Element {
  const ids = useId().replace(/:/g, '')
  const hazeId = `pet-ar-haze-${ids}`
  const w = scene.width
  const b = scene.bottom
  const sky = Math.max(24, scene.top)
  const unit = Math.min(1, sky / 78)

  return (
    <g>
      <defs>
        <linearGradient
          id={hazeId}
          x1="0"
          y1={sky - 26}
          x2="0"
          y2={b}
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor="#fffbeb" stopOpacity={0} />
          <stop offset="100%" stopColor="#fde68a" stopOpacity={0.52} />
        </linearGradient>
      </defs>

      {/* 원경: 햇볕을 머금은 황금 사막 모래 언덕 능선 */}
      <path
        d={`M0 ${b} V${sky - 8 * unit} Q${w * 0.18} ${sky - 28 * unit} ${w * 0.36} ${sky - 10 * unit} T${w * 0.72} ${sky - 24 * unit} T${w} ${sky - 12 * unit} V${b} Z`}
        fill="#f5ca73"
        opacity={0.72}
      />

      {/* 원경 사암 돔·아치 실루엣 (아지랑이 속 이국적 원근감) */}
      {w >= 300 && (
        <g fill="#d69745" opacity={0.42}>
          <path
            d={`M${w * 0.24 - 14} ${sky} V${sky - 16 * unit} Q${w * 0.24} ${sky - 30 * unit} ${w * 0.24 + 14} ${sky - 16 * unit} V${sky} Z`}
          />
          <rect x={w * 0.24 - 22} y={sky - 22 * unit} width={4} height={24 * unit} />
          <path
            d={`M${w * 0.44 - 12} ${sky} V${sky - 11 * unit} Q${w * 0.44} ${sky - 20 * unit} ${w * 0.44 + 12} ${sky - 11 * unit} V${sky} H${w * 0.44 + 6} V${sky - 9 * unit} Q${w * 0.44} ${sky - 14 * unit} ${w * 0.44 - 6} ${sky - 9 * unit} V${sky} Z`}
          />
        </g>
      )}

      {/* 중경: S자로 흐르는 눈부신 입체 모래 언덕 (빛면 + 따뜻한 황토 그늘면) */}
      <path
        d={`M0 ${b} V${sky + 4} Q${w * 0.26} ${sky - 20 * unit} ${w * 0.5} ${sky - 2} T${w * 0.9} ${sky - 18 * unit} L${w} ${sky - 12 * unit} V${b} Z`}
        fill="#eeb95c"
        opacity={0.82}
      />
      <path
        d={`M${w * 0.26} ${sky - 19 * unit} Q${w * 0.38} ${sky - 9 * unit} ${w * 0.5} ${sky - 2} V${b} H${w * 0.24} Z`}
        fill="#cf8e38"
        opacity={0.26}
      />
      <path
        d={`M0 ${sky + 4} Q${w * 0.26} ${sky - 20 * unit} ${w * 0.5} ${sky - 2} T${w * 0.9} ${sky - 18 * unit} L${w} ${sky - 12 * unit}`}
        fill="none"
        stroke="#fef9c3"
        strokeWidth={1.8}
        opacity={0.88}
      />

      {/* 사막 지평선 뜨거운 황금빛 아지랑이 띠 */}
      {b > sky - 26 && (
        <rect
          x={0}
          y={sky - 26}
          width={w}
          height={Math.max(0, b - (sky - 26))}
          fill={`url(#${hazeId})`}
        />
      )}
    </g>
  )
}

/**
 * 루디브리엄 장난감 하늘나라 풍경 (메이플스토리 220000000):
 * 파스텔 구름 너머 원경 장난감 성 실루엣 + 하늘에 떠 있는 노란 레고 블록 발판과 사다리·작은 장난감 탑
 */
export function LudibriumVista({ scene }: { scene: Scene }): React.JSX.Element {
  const ids = useId().replace(/:/g, '')
  const hazeId = `pet-ld-haze-${ids}`
  const w = scene.width
  const b = scene.bottom
  const sky = Math.max(24, scene.top)
  const unit = Math.min(1, sky / 78)

  return (
    <g>
      <defs>
        <linearGradient
          id={hazeId}
          x1="0"
          y1={sky - 24}
          x2="0"
          y2={b}
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor="#eff6ff" stopOpacity={0} />
          <stop offset="100%" stopColor="#fef9c3" stopOpacity={0.36} />
        </linearGradient>
      </defs>

      {/* 원경: 구름 너머 은은한 파스텔 장난감 성 실루엣 */}
      <g fill="#7bb5f0" opacity={0.44}>
        <path
          d={`M${w * 0.14} ${b} V${sky - 14 * unit} H${w * 0.24} V${b} Z M${w * 0.19 - 7} ${sky - 14 * unit} L${w * 0.19} ${sky - 30 * unit} L${w * 0.19 + 7} ${sky - 14 * unit} Z`}
        />
        <path
          d={`M${w * 0.42} ${b} V${sky - 22 * unit} H${w * 0.56} V${b} Z M${w * 0.45 - 6} ${sky - 22 * unit} L${w * 0.45} ${sky - 38 * unit} L${w * 0.45 + 6} ${sky - 22 * unit} Z M${w * 0.53 - 6} ${sky - 22 * unit} L${w * 0.53} ${sky - 34 * unit} L${w * 0.53 + 6} ${sky - 22 * unit} Z`}
        />
        <path
          d={`M${w * 0.86} ${b} V${sky - 18 * unit} H${w * 0.96} V${b} Z M${w * 0.91 - 8} ${sky - 18 * unit} L${w * 0.91} ${sky - 35 * unit} L${w * 0.91 + 8} ${sky - 18 * unit} Z`}
        />
      </g>

      {/* 중경: 루디브리엄 상징 노란 공중 장난감 블록 발판 + 작은 사다리 (좌측 제목 자리 제외) */}
      {w >= 300 && (
        <g opacity={0.78}>
          {[
            { px: w * 0.47, py: sky * 0.54, pw: 44 },
            { px: w * 0.9, py: sky * 0.46, pw: 34 }
          ].map(({ px, py, pw }, idx) => (
            <g key={px}>
              <rect
                x={px - pw / 2}
                y={py}
                width={pw}
                height={7}
                rx={1.4}
                fill="#eab308"
                stroke="#a16207"
                strokeWidth={0.85}
              />
              <rect
                x={px - pw / 2 + 2}
                y={py + 1.2}
                width={pw - 4}
                height={1.8}
                fill="#fef08a"
                opacity={0.75}
              />
              {/* 블록 발판 아래 매달린 작은 장난감 사다리 */}
              <path
                d={`M${px + (idx === 0 ? 10 : -8)} ${py + 7} V${py + 24} M${px + (idx === 0 ? 15 : -3)} ${py + 7} V${py + 24} M${px + (idx === 0 ? 10 : -8)} ${py + 12} H${px + (idx === 0 ? 15 : -3)} M${px + (idx === 0 ? 10 : -8)} ${py + 18} H${px + (idx === 0 ? 15 : -3)}`}
                stroke={idx === 0 ? '#2563eb' : '#ec4899'}
                strokeWidth={1.1}
                fill="none"
              />
              {idx === 0 && (
                /* 발판 위 작은 알록달록 장난감 탑 장식 */
                <g transform={`translate(${(px - 8).toFixed(1)} ${py.toFixed(1)})`}>
                  <rect
                    x={-5}
                    y={-11}
                    width={10}
                    height={11}
                    rx={1}
                    fill="#f472b6"
                    stroke="#9d174d"
                    strokeWidth={0.75}
                  />
                  <path
                    d="M-7 -11 L0 -20 L7 -11 Z"
                    fill="#38bdf8"
                    stroke="#0369a1"
                    strokeWidth={0.75}
                  />
                  <circle cx={0} cy={-6} r={2} fill="#fef08a" />
                </g>
              )}
            </g>
          ))}
        </g>
      )}

      {b > sky - 24 && (
        <rect
          x={0}
          y={sky - 24}
          width={w}
          height={Math.max(0, b - (sky - 24))}
          fill={`url(#${hazeId})`}
        />
      )}
    </g>
  )
}

/**
 * 아쿠아리움 심해 배경 풍경 (메이플스토리 230000000):
 * 상단 흔들리는 수면 빛결(Water Surface Caustics) + 원경 해저 암초 아치·산호 능선 + 먼 물고기 떼
 */
export function AquariumVista({ scene }: { scene: Scene }): React.JSX.Element {
  const ids = useId().replace(/:/g, '')
  const surfId = `pet-aq-surf-${ids}`
  const w = scene.width
  const b = scene.bottom
  const sky = Math.max(24, scene.top)
  const unit = Math.min(1, sky / 78)

  return (
    <g>
      <defs>
        <linearGradient
          id={surfId}
          x1="0"
          y1="0"
          x2="0"
          y2={Math.max(16, sky * 0.4)}
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor="#a5f3fc" stopOpacity={0.34} />
          <stop offset="55%" stopColor="#38bdf8" stopOpacity={0.12} />
          <stop offset="100%" stopColor="#0284c7" stopOpacity={0} />
        </linearGradient>
      </defs>

      {/* 바닷속 수면 빛결 (카드 맨 위쪽 물결 반사) */}
      <rect x={0} y={0} width={w} height={Math.max(16, sky * 0.4)} fill={`url(#${surfId})`} />
      <path
        d={`M0 4 Q${w * 0.12} 9 ${w * 0.25} 4 T${w * 0.5} 4 T${w * 0.75} 4 T${w} 4`}
        fill="none"
        stroke="#cffafe"
        strokeWidth={1.6}
        opacity={0.38}
      />

      {/* 원경: 해저 암초 능선과 바닷속 자연 돌다리 아치 실루엣 */}
      <path
        d={`M0 ${b} V${sky - 6 * unit} Q${w * 0.14} ${sky - 24 * unit} ${w * 0.28} ${sky - 8 * unit} T${w * 0.56} ${sky - 26 * unit} T${w * 0.86} ${sky - 18 * unit} L${w} ${sky - 8 * unit} V${b} Z`}
        fill="#0b3e69"
        opacity={0.62}
      />
      {/* 중경: 짙은 청록 해저 산호 실루엣 */}
      <path
        d={`M0 ${b} V${sky + 4} Q${w * 0.2} ${sky - 14 * unit} ${w * 0.42} ${sky + 2} T${w * 0.82} ${sky - 16 * unit} L${w} ${sky - 4 * unit} V${b} Z`}
        fill="#134c78"
        opacity={0.58}
      />

      {/* 먼 바닷속을 헤엄치는 작은 물고기 떼 실루엣 */}
      {w >= 280 && (
        <g fill="#7dd3fc" opacity={0.34}>
          {[
            [w * 0.36, sky * 0.44, 0.85],
            [w * 0.4, sky * 0.36, 0.7],
            [w * 0.43, sky * 0.48, 0.65],
            [w * 0.52, sky * 0.28, 0.75],
            [w * 0.55, sky * 0.34, 0.6]
          ].map(([fx, fy, s], idx) => (
            <path
              key={idx}
              transform={`translate(${fx.toFixed(1)} ${fy.toFixed(1)}) scale(${s})`}
              d="M-5 0 Q0 -3.2 4 0 Q0 3.2 -5 0 Z M-4.5 0 L-8 -2.6 V2.6 Z"
            />
          ))}
        </g>
      )}
    </g>
  )
}

/**
 * 리프레 용의 협곡·원시림 원경 풍경 (메이플스토리 240000000):
 * 짙은 옥빛 안개 너머 솟은 용의 협곡 바위 봉우리 + 햇살 띤 초록 원시림 능선
 */
export function LeafreVista({ scene }: { scene: Scene }): React.JSX.Element {
  const ids = useId().replace(/:/g, '')
  const mistId = `pet-lf-mist-${ids}`
  const glowId = `pet-lf-glow-${ids}`
  const w = scene.width
  const b = scene.bottom
  const sky = Math.max(24, scene.top)
  const unit = Math.min(1, sky / 78)

  return (
    <g>
      <defs>
        <radialGradient id={glowId} cx="74%" cy="16%" r="55%">
          <stop offset="0%" stopColor="#fefce8" stopOpacity={0.44} />
          <stop offset="55%" stopColor="#d9f99d" stopOpacity={0.18} />
          <stop offset="100%" stopColor="#a7f3d0" stopOpacity={0} />
        </radialGradient>
        <linearGradient
          id={mistId}
          x1="0"
          y1={sky - 24}
          x2="0"
          y2={b}
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor="#ecfdf5" stopOpacity={0} />
          <stop offset="100%" stopColor="#d9f99d" stopOpacity={0.42} />
        </linearGradient>
      </defs>

      {/* 햇살 머금은 리프레 상공 빛무리 */}
      <rect x={0} y={0} width={w} height={b} fill={`url(#${glowId})`} />

      {/* 원경: 맑은 협곡 안개 너머 솟은 리프레 용의 협곡 기암 봉우리들 */}
      <path
        d={`M0 ${b} V${sky - 14 * unit} L${w * 0.12} ${sky - 34 * unit} L${w * 0.24} ${sky - 18 * unit} L${w * 0.38} ${sky - 42 * unit} L${w * 0.54} ${sky - 20 * unit} L${w * 0.7} ${sky - 46 * unit} L${w * 0.88} ${sky - 26 * unit} L${w} ${sky - 36 * unit} V${b} Z`}
        fill="#6cb8be"
        opacity={0.58}
      />
      <path
        d={`M${w * 0.38} ${sky - 42 * unit} L${w * 0.33} ${sky - 29 * unit} L${w * 0.42} ${sky - 31 * unit} Z M${w * 0.7} ${sky - 46 * unit} L${w * 0.64} ${sky - 31 * unit} L${w * 0.74} ${sky - 33 * unit} Z`}
        fill="#ecfdf5"
        opacity={0.52}
      />

      {/* 중경: 밝은 초록 원시림 능선 + 햇살 띤 나무 꼭대기 */}
      <ForestCanopy scene={scene} color="#3ea868" opacity={0.58} rise={34 * unit} salt={75} />
      <ForestCanopy scene={scene} color="#68c97e" opacity={0.44} rise={20 * unit} salt={91} />
      {b > sky - 24 && (
        <rect
          x={0}
          y={sky - 24}
          width={w}
          height={Math.max(0, b - (sky - 24))}
          fill={`url(#${mistId})`}
        />
      )}
    </g>
  )
}

/**
 * 오르비스 하늘섬 구름바다 원경 (메이플스토리 200000000):
 * 상단 황금빛 천공 후광 + 2겹 분홍·흰색 구름 지평선 + 멀리 떠 있는 바위섬과 그리스 신전 아치 실루엣
 */
export function OrbisVista({ scene }: { scene: Scene }): React.JSX.Element {
  const ids = useId().replace(/:/g, '')
  const haloId = `pet-ob-halo-${ids}`
  const w = scene.width
  const b = scene.bottom
  const sky = Math.max(24, scene.top)
  const unit = Math.min(1, sky / 78)

  return (
    <g>
      <defs>
        <radialGradient id={haloId} cx="74%" cy="18%" r="48%">
          <stop offset="0%" stopColor="#fffbeb" stopOpacity={0.55} />
          <stop offset="45%" stopColor="#bae6fd" stopOpacity={0.22} />
          <stop offset="100%" stopColor="#60a5fa" stopOpacity={0} />
        </radialGradient>
      </defs>
      <rect width={w} height={b} fill={`url(#${haloId})`} />

      {/* 원경: 하나로 매끄럽게 이어진 분홍·흰색 뭉게구름 띠 (겹침 원 경계 없이 포근하게) */}
      <path
        d={`M0 ${b} V${sky - 8 * unit} Q${w * 0.08} ${sky - 22 * unit} ${w * 0.18} ${sky - 12 * unit} Q${w * 0.28} ${sky - 28 * unit} ${w * 0.4} ${sky - 14 * unit} Q${w * 0.52} ${sky - 30 * unit} ${w * 0.64} ${sky - 14 * unit} Q${w * 0.78} ${sky - 28 * unit} ${w * 0.9} ${sky - 14 * unit} Q${w * 0.96} ${sky - 22 * unit} ${w} ${sky - 12 * unit} V${b} Z`}
        fill="#fce7f3"
        opacity={0.44}
      />
      <path
        d={`M0 ${b} V${sky + 2} Q${w * 0.11} ${sky - 14 * unit} ${w * 0.23} ${sky - 2} Q${w * 0.35} ${sky - 18 * unit} ${w * 0.48} ${sky - 4 * unit} Q${w * 0.62} ${sky - 18 * unit} ${w * 0.75} ${sky - 4 * unit} Q${w * 0.88} ${sky - 16 * unit} ${w} ${sky - 4 * unit} V${b} Z`}
        fill="#ffffff"
        opacity={0.62}
      />
      <path
        d={`M0 ${sky + 2} Q${w * 0.11} ${sky - 14 * unit} ${w * 0.23} ${sky - 2} Q${w * 0.35} ${sky - 18 * unit} ${w * 0.48} ${sky - 4 * unit} Q${w * 0.62} ${sky - 18 * unit} ${w * 0.75} ${sky - 4 * unit} Q${w * 0.88} ${sky - 16 * unit} ${w} ${sky - 4 * unit}`}
        fill="none"
        stroke="#ffffff"
        strokeWidth={1.6}
        opacity={0.75}
      />

      {/* 원경: 하늘에 떠 있는 작은 바위섬과 그리스 대리석 아치·고깔 탑 실루엣 */}
      {w >= 300 && (
        <g opacity={0.56}>
          {/* 중앙-왼쪽 떠 있는 대리석 신전섬 */}
          <g
            transform={`translate(${(w * 0.43).toFixed(1)} ${(sky * 0.58).toFixed(1)}) scale(${(0.76 * unit).toFixed(2)})`}
          >
            <path d="M-24 0 L-16 14 L-4 20 L8 13 L18 16 L24 0 Z" fill="#94a3b8" />
            <ellipse cx={0} cy={0} rx={25} ry={3.2} fill="#86efac" />
            <rect x={-15} y={-18} width={30} height={3} fill="#f8fafc" />
            <rect x={-12} y={-15} width={3.5} height={15} fill="#f1f5f9" />
            <rect x={-1.8} y={-15} width={3.5} height={15} fill="#f1f5f9" />
            <rect x={8.5} y={-15} width={3.5} height={15} fill="#f1f5f9" />
          </g>
          {/* 오른쪽 끝 먼 작은 날개섬 */}
          <g
            transform={`translate(${(w * 0.93).toFixed(1)} ${(sky * 0.42).toFixed(1)}) scale(${(0.62 * unit).toFixed(2)})`}
          >
            <path d="M-15 0 L-8 12 L2 16 L10 10 L15 0 Z" fill="#94a3b8" />
            <ellipse cx={0} cy={0} rx={16} ry={2.4} fill="#86efac" />
            <rect x={-6} y={-10} width={12} height={10} fill="#fef9e7" />
            <path d="M-9 -10 L0 -23 L9 -10 Z" fill="#f472b6" />
          </g>
        </g>
      )}
    </g>
  )
}

/**
 * 마가티아 보름달 밤하늘·니할 사막 풍경 (메이플스토리 261000000):
 * 거대한 은빛 보름달과 밤별 + 달빛 받는 사막 모래 언덕 + 연금술 도시 첨탑·파이프 실루엣 + 신비로운 보라 안개
 */
export function MagatiaVista({ scene }: { scene: Scene }): React.JSX.Element {
  const ids = useId().replace(/:/g, '')
  const moonGlowId = `pet-mg-moonglow-${ids}`
  const mistId = `pet-mg-mist-${ids}`
  const w = scene.width
  const b = scene.bottom
  const sky = Math.max(24, scene.top)
  const unit = Math.min(1, sky / 78)
  const moonX = w * 0.89
  const moonY = Math.max(18, sky * 0.34)
  const moonR = Math.max(8, 16 * unit)

  return (
    <g>
      <defs>
        <radialGradient id={moonGlowId}>
          <stop offset="0%" stopColor="#fef9c3" stopOpacity={0.52} />
          <stop offset="45%" stopColor="#c084fc" stopOpacity={0.22} />
          <stop offset="100%" stopColor="#6366f1" stopOpacity={0} />
        </radialGradient>
        <linearGradient
          id={mistId}
          x1="0"
          y1={sky - 24}
          x2="0"
          y2={b}
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor="#a855f7" stopOpacity={0} />
          <stop offset="100%" stopColor="#7e22ce" stopOpacity={0.24} />
        </linearGradient>
      </defs>

      {/* 밤하늘 별빛 */}
      <g fill="#fef9c3">
        {[
          [0.12, 0.18, 0.9],
          [0.26, 0.12, 1.2],
          [0.39, 0.24, 0.8],
          [0.52, 0.14, 1.1],
          [0.64, 0.22, 0.85],
          [0.74, 0.12, 1.25],
          [0.95, 0.26, 0.9]
        ].map(([rx, ry, r], idx) => (
          <circle
            key={idx}
            className="pet-twinkle"
            style={{ animationDelay: `${idx * 0.55}s` }}
            cx={w * rx}
            cy={sky * ry}
            r={r * Math.max(0.65, unit)}
            opacity={0.78}
          />
        ))}
      </g>

      {/* 마가티아 상징 거대한 보름달 + 은빛 분화구 + 후광 */}
      <circle cx={moonX} cy={moonY} r={moonR * 3.2} fill={`url(#${moonGlowId})`} />
      <circle cx={moonX} cy={moonY} r={moonR} fill="#fef3c7" opacity={0.94} />
      <circle
        cx={moonX - moonR * 0.28}
        cy={moonY - moonR * 0.18}
        r={moonR * 0.24}
        fill="#e5d3a3"
        opacity={0.55}
      />
      <circle
        cx={moonX + moonR * 0.3}
        cy={moonY + moonR * 0.22}
        r={moonR * 0.18}
        fill="#e5d3a3"
        opacity={0.5}
      />
      <circle
        cx={moonX + moonR * 0.1}
        cy={moonY - moonR * 0.35}
        r={moonR * 0.12}
        fill="#e5d3a3"
        opacity={0.45}
      />

      {/* 원경: 달빛을 받는 밤의 니할 사막 모래 언덕 능선 */}
      <path
        d={`M0 ${b} V${sky - 10 * unit} Q${w * 0.22} ${sky - 26 * unit} ${w * 0.44} ${sky - 10 * unit} T${w * 0.84} ${sky - 22 * unit} L${w} ${sky - 14 * unit} V${b} Z`}
        fill="#393059"
        opacity={0.74}
      />
      <path
        d={`M0 ${sky - 10 * unit} Q${w * 0.22} ${sky - 26 * unit} ${w * 0.44} ${sky - 10 * unit} T${w * 0.84} ${sky - 22 * unit} L${w} ${sky - 14 * unit}`}
        fill="none"
        stroke="#a78bfa"
        strokeWidth={1.1}
        opacity={0.34}
      />

      {/* 중경: 어두운 연금술 마을 지붕·굴뚝 실루엣 + 은은한 불빛 창 */}
      {w >= 280 && (
        <g opacity={0.64}>
          <path
            d={`M${w * 0.34} ${b} V${sky - 16 * unit} L${w * 0.37} ${sky - 30 * unit} L${w * 0.4} ${sky - 16 * unit} H${w * 0.45} V${sky - 22 * unit} H${w * 0.48} V${sky - 12 * unit} L${w * 0.52} ${sky - 24 * unit} L${w * 0.56} ${sky - 12 * unit} V${b} Z`}
            fill="#27223d"
          />
          <rect
            x={w * 0.365}
            y={sky - 14 * unit}
            width={3.2}
            height={4.5}
            rx={1}
            fill="#fde047"
            opacity={0.75}
          />
          <rect
            x={w * 0.515}
            y={sky - 10 * unit}
            width={3.2}
            height={4.5}
            rx={1}
            fill="#4ade80"
            opacity={0.7}
          />
        </g>
      )}

      {/* 보라 연금술 밤안개 */}
      {b > sky - 24 && (
        <rect
          x={0}
          y={sky - 24}
          width={w}
          height={Math.max(0, b - (sky - 24))}
          fill={`url(#${mistId})`}
        />
      )}
    </g>
  )
}

/**
 * 시간의 신전 에메랄드 오로라·모래시계 문양 원경 (메이플스토리 270000000):
 * 신비로운 에메랄드 하늘·오로라 커튼 + 하늘에 은은히 떠오른 거대 황금 모래시계 문양 + 옥빛 구름 바다·원경 신전 기둥
 */
export function TempleOfTimeVista({ scene }: { scene: Scene }): React.JSX.Element {
  const ids = useId().replace(/:/g, '')
  const aurora1Id = `pet-tt-au1-${ids}`
  const aurora2Id = `pet-tt-au2-${ids}`
  const emblemGlowId = `pet-tt-emblem-${ids}`
  const mistId = `pet-tt-mist-${ids}`
  const w = scene.width
  const b = scene.bottom
  const sky = Math.max(24, scene.top)
  const unit = Math.min(1, sky / 78)
  const emblemX = w * 0.48
  const emblemY = sky * 0.48
  const emblemScale = Math.max(0.32, Math.min(1, sky / 86))

  return (
    <g>
      <defs>
        <linearGradient id={aurora1Id} x1="0" y1="0" x2="1" y2="0.4">
          <stop offset="0%" stopColor="#6ee7b7" stopOpacity={0} />
          <stop offset="28%" stopColor="#a7f3d0" stopOpacity={0.44} />
          <stop offset="65%" stopColor="#ecfdf5" stopOpacity={0.42} />
          <stop offset="100%" stopColor="#fef08a" stopOpacity={0} />
        </linearGradient>
        <linearGradient id={aurora2Id} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="#5eead4" stopOpacity={0} />
          <stop offset="45%" stopColor="#99f6e4" stopOpacity={0.36} />
          <stop offset="82%" stopColor="#d1fae5" stopOpacity={0.38} />
          <stop offset="100%" stopColor="#a7f3d0" stopOpacity={0} />
        </linearGradient>
        <radialGradient id={emblemGlowId}>
          <stop offset="0%" stopColor="#ffffff" stopOpacity={0.52} />
          <stop offset="48%" stopColor="#fef08a" stopOpacity={0.28} />
          <stop offset="100%" stopColor="#5eead4" stopOpacity={0} />
        </radialGradient>
        <linearGradient
          id={mistId}
          x1="0"
          y1={sky - 24}
          x2="0"
          y2={b}
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor="#ecfdf5" stopOpacity={0} />
          <stop offset="100%" stopColor="#ffffff" stopOpacity={0.58} />
        </linearGradient>
      </defs>

      {/* 환한 에메랄드 하늘 반짝임 */}
      <g fill="#ffffff">
        {[
          [0.14, 0.14, 0.9],
          [0.29, 0.2, 1.1],
          [0.44, 0.12, 0.85],
          [0.58, 0.18, 1.2],
          [0.78, 0.14, 0.95],
          [0.91, 0.22, 1.1]
        ].map(([rx, ry, r], idx) => (
          <circle
            key={idx}
            className="pet-twinkle"
            style={{ animationDelay: `${idx * 0.48}s` }}
            cx={w * rx}
            cy={sky * ry}
            r={r * Math.max(0.65, unit)}
            opacity={0.82}
          />
        ))}
      </g>

      {/* 하늘을 가로질러 흐르는 에메랄드·옥빛 오로라 커튼 */}
      <path
        d={`M0 ${sky * 0.36} Q${w * 0.24} ${sky * 0.1} ${w * 0.52} ${sky * 0.32} T${w} ${sky * 0.14} V${sky * 0.44} Q${w * 0.72} ${sky * 0.62} ${w * 0.46} ${sky * 0.48} T0 ${sky * 0.56} Z`}
        fill={`url(#${aurora1Id})`}
      />
      <path
        d={`M${w * 0.12} ${sky * 0.22} Q${w * 0.42} ${sky * 0.42} ${w * 0.74} ${sky * 0.16} T${w} ${sky * 0.28} V${sky * 0.48} Q${w * 0.7} ${sky * 0.36} ${w * 0.4} ${sky * 0.56} T${w * 0.12} ${sky * 0.38} Z`}
        fill={`url(#${aurora2Id})`}
      />

      {/* 배경 하늘의 신비로운 시간의 신전 거대 모래시계 문양 (시계 대신 엠블럼) */}
      <g
        transform={`translate(${emblemX.toFixed(1)} ${emblemY.toFixed(1)}) scale(${emblemScale.toFixed(2)})`}
        opacity={w < 240 ? 0.48 : 0.68}
      >
        {/* 문양 뒤 부드러운 빛무리 */}
        <circle cx={0} cy={0} r={46} fill={`url(#${emblemGlowId})`} />
        {/* 바깥 마법진 원형 고리와 눈금 */}
        <circle
          cx={0}
          cy={0}
          r={35}
          fill="none"
          stroke="#ecfdf5"
          strokeWidth={1.2}
          opacity={0.85}
        />
        <circle
          cx={0}
          cy={0}
          r={30}
          fill="none"
          stroke="#fef08a"
          strokeWidth={1}
          strokeDasharray="2.5 3.5"
          opacity={0.88}
        />
        {/* 4방위 마름모 장식 별 */}
        {[
          [0, -35],
          [0, 35],
          [-35, 0],
          [35, 0]
        ].map(([dx, dy], idx) => (
          <path
            key={idx}
            d={`M${dx} ${dy - 3.2} L${dx + 2.4} ${dy} L${dx} ${dy + 3.2} L${dx - 2.4} ${dy} Z`}
            fill="#fef9c3"
          />
        ))}
        {/* 양옆 날개형 곡선 오너먼트 */}
        <path
          d="M-24 -8 Q-32 0 -24 8 M24 -8 Q32 0 24 8"
          fill="none"
          stroke="#ecfdf5"
          strokeWidth={1.3}
          strokeLinecap="round"
        />
        {/* 모래시계 상·하단 황금 장식 틀과 지지 기둥 */}
        <rect
          x={-17}
          y={-25}
          width={34}
          height={3.6}
          rx={1.5}
          fill="#f59e0b"
          stroke="#fef9c3"
          strokeWidth={0.8}
        />
        <rect
          x={-17}
          y={21.4}
          width={34}
          height={3.6}
          rx={1.5}
          fill="#f59e0b"
          stroke="#fef9c3"
          strokeWidth={0.8}
        />
        <path
          d="M-14 -21.4 V21.4 M14 -21.4 V21.4"
          stroke="#fef08a"
          strokeWidth={1.2}
          opacity={0.85}
        />
        {/* 모래시계 유리 몸체 */}
        <path
          d="M-12.5 -21.4 C-12.5 -8 -2 -3 -1.2 0 C-2 3 -12.5 8 -12.5 21.4 H12.5 C12.5 8 2 3 1.2 0 C2 -3 12.5 -8 12.5 -21.4 Z"
          fill="#ffffff"
          fillOpacity={0.28}
          stroke="#ffffff"
          strokeWidth={1.45}
          strokeLinejoin="round"
        />
        {/* 위쪽·아래쪽 빛나는 황금 모래와 떨어지는 모래 줄기 */}
        <path d="M-8.5 -13.5 H8.5 Q5 -4 0 -1 Q-5 -4 -8.5 -13.5 Z" fill="#facc15" opacity={0.92} />
        <path d="M0 -1 V17" stroke="#fef9c3" strokeWidth={1.3} strokeDasharray="2 1.8" />
        <path d="M-10.5 21 Q0 9.5 10.5 21 Z" fill="#f59e0b" opacity={0.92} />
      </g>

      {/* 원경: 하나로 이어진 옥빛·상아빛 구름 바다 + 멀리 흐릿한 고대 신전 기둥 아치 실루엣 */}
      <path
        d={`M0 ${b} V${sky - 6 * unit} Q${w * 0.12} ${sky - 22 * unit} ${w * 0.25} ${sky - 10 * unit} Q${w * 0.38} ${sky - 24 * unit} ${w * 0.52} ${sky - 10 * unit} Q${w * 0.68} ${sky - 24 * unit} ${w * 0.84} ${sky - 10 * unit} Q${w * 0.94} ${sky - 18 * unit} ${w} ${sky - 8 * unit} V${b} Z`}
        fill="#ccfbf1"
        opacity={0.46}
      />
      <path
        d={`M0 ${b} V${sky + 4} Q${w * 0.15} ${sky - 12 * unit} ${w * 0.31} ${sky} Q${w * 0.48} ${sky - 14 * unit} ${w * 0.65} ${sky} Q${w * 0.82} ${sky - 12 * unit} ${w} ${sky} V${b} Z`}
        fill="#ffffff"
        opacity={0.54}
      />
      {w >= 300 && (
        <g fill="#38a399" opacity={0.34}>
          <rect x={w * 0.3} y={sky - 22 * unit} width={44 * unit} height={3.5 * unit} />
          {[0, 12, 24, 36].map((dx) => (
            <rect
              key={dx}
              x={w * 0.3 + (dx + 2) * unit}
              y={sky - 19 * unit}
              width={4.5 * unit}
              height={24 * unit}
            />
          ))}
        </g>
      )}

      {b > sky - 24 && (
        <rect
          x={0}
          y={sky - 24}
          width={w}
          height={Math.max(0, b - (sky - 24))}
          fill={`url(#${mistId})`}
        />
      )}
    </g>
  )
}

/**
 * 커닝시티 원경·중경 도심 스카이라인 (메이플스토리 103000000):
 * 야경 스모그 빛무리 + 원경 마천루(붉은 항공등·창문 불빛) + 중경 고가 지하철 다리 아치
 */
export function CitySkyline({ scene }: { scene: Scene }): React.JSX.Element | null {
  const ids = useId().replace(/:/g, '')
  const smogId = `pet-kc-smog-${ids}`
  const sky = scene.top
  if (sky < 20) return null
  const w = scene.width
  const b = scene.bottom
  const unit = Math.min(1, sky / 78)

  const farBuildings: React.ReactNode[] = []
  let x = w * 0.04
  for (let index = 0; x < w; index += 1) {
    const bw = (16 + seeded(index, 41) * 20) * Math.min(1, w / 420)
    // 왼쪽(제목 영역)은 낮게, 오른쪽 도심으로 갈수록 높게 솟는다
    const ratio = x / w
    const maxH = sky * (0.28 + 0.56 * ratio)
    const bh = Math.min(maxH, (18 + seeded(index, 42) * 46) * unit)
    const top = highestGround(scene, x, x + bw) - bh
    const litRows = Math.max(0, Math.min(4, Math.floor((bh - 8) / 8)))
    const buildingHeight = Math.max(0, b - top)
    farBuildings.push(
      <g key={`far-${index}`}>
        <rect x={x} y={top} width={bw} height={buildingHeight} fill="#1e2542" opacity={0.72} />
        <rect
          x={x}
          y={top}
          width={Math.max(1.5, bw * 0.22)}
          height={buildingHeight}
          fill="#334155"
          opacity={0.35}
        />
        {/* 붉은 옥상 항공장애등 */}
        {index % 3 === 1 && ratio > 0.35 && (
          <circle cx={x + bw * 0.5} cy={top - 2} r={1.2} fill="#f87171" opacity={0.85} />
        )}
        {/* 멀리 켜진 도심 창문 불빛 */}
        {w >= 280 &&
          Array.from({ length: litRows }, (_, r) =>
            seeded(index * 7 + r, 47) > 0.42 ? (
              <rect
                key={r}
                x={x + 3 + (r % 2) * (bw * 0.38)}
                y={top + 5 + r * 7}
                width={Math.max(2, bw * 0.24)}
                height={2.2}
                fill={r % 2 === 0 ? '#fde68a' : '#67e8f9'}
                opacity={0.42}
              />
            ) : null
          )}
      </g>
    )
    x += bw + 4
  }

  // 중경 고가 지하철 철교 아치 (커닝시티 지하철 감성)
  const bridgeY = sky + 6
  const archSpan = Math.max(26, w * 0.11)
  const archCount = Math.ceil(w / archSpan) + 1

  return (
    <g>
      <defs>
        <linearGradient
          id={smogId}
          x1="0"
          y1={sky - 30}
          x2="0"
          y2={b}
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor="#64748b" stopOpacity={0} />
          <stop offset="100%" stopColor="#94a3b8" stopOpacity={0.32} />
        </linearGradient>
      </defs>
      {farBuildings}
      {/* 중경 고가 철교 실루엣 (상판·교각은 채우고 아치 아래 통로는 뚫어 원경 빌딩이 비치게 한다) */}
      <g opacity={0.48}>
        <rect x={0} y={bridgeY - 5 * unit} width={w} height={4 * unit} fill="#334155" />
        <path
          d={Array.from({ length: archCount }, (_, idx) => {
            const ax = idx * archSpan
            const deckTop = Math.min(b, bridgeY - 2 * unit)
            const springY = Math.min(b, bridgeY + 6 * unit)
            const crownY = Math.min(b, bridgeY - 1 * unit)
            return `M${ax} ${b} V${deckTop} H${ax + archSpan} V${b} H${ax + archSpan - 4} V${springY} Q${ax + archSpan * 0.5} ${crownY} ${ax + 4} ${springY} V${b} Z`
          }).join(' ')}
          fill="#262f47"
        />
      </g>
      {b > sky - 30 && (
        <rect
          x={0}
          y={sky - 30}
          width={w}
          height={Math.max(0, b - (sky - 30))}
          fill={`url(#${smogId})`}
        />
      )}
    </g>
  )
}

/** 큰 건물 배율: want배로 그리되 높이(height)가 카드 위로 넘치면 줄인다 (설정의 작은 마을 미리보기) */
function fitScale(ground: number, height: number, want: number): number {
  return Math.max(0.15, Math.min(want, (ground - 4) / height))
}

/**
 * 헤네시스 궁수 교육원·장로의 큰 버섯 나무집 (메이플스토리 100000000 우측 대표 건물 재현):
 * 울창한 초록 잎사귀가 감싼 2층 크림 나무집 위에 노란 점박이 빨간·주황 2단 버섯 갓, 붉은 황금 깃발 두 개, 꼭대기 노란 작은 버섯 망루
 */
export function MushroomHall({ scene }: { scene: Scene }): React.JSX.Element {
  const probeHalf = Math.min(54, Math.round(scene.width * 0.16))
  const x = flattestX(scene, 0.62, 0.84, probeHalf)
  const ground = highestGround(scene, x - probeHalf, x + probeHalf) + 2
  const scale = fitScale(ground, 114, 1.06)
  const moundFoot = Math.max(
    6,
    (lowestGround(scene, x - probeHalf, x + probeHalf) + 6 - ground) / scale
  )
  return (
    <g transform={`translate(${x.toFixed(1)} ${ground.toFixed(1)}) scale(${scale.toFixed(3)})`}>
      {/* 비탈에서도 뜨지 않게 아래쪽 부드러운 자갈·잔디 언덕 받침 */}
      <path d={`M-46 ${moundFoot} Q-42 4 -34 -2 H34 Q42 4 46 ${moundFoot} Z`} fill="#cbd5e0" />
      <path d="M-36 -2 H36" stroke="#4ade80" strokeWidth={3.4} strokeLinecap="round" />

      {/* 뒤쪽 울창한 초록 잎사귀 수관 */}
      <g>
        <circle cx={-34} cy={-38} r={16} fill="#15803d" />
        <circle cx={-26} cy={-56} r={15} fill="#16a34a" />
        <circle cx={-16} cy={-82} r={14} fill="#22c55e" />
        <circle cx={28} cy={-64} r={16} fill="#166534" />
        <circle cx={34} cy={-44} r={15} fill="#15803d" />
        <circle cx={-28} cy={-48} r={6} fill="#86efac" opacity={0.45} />
        <circle cx={26} cy={-70} r={5.5} fill="#86efac" opacity={0.4} />
      </g>

      {/* 오른쪽 아래 나무 기둥과 작은 주황 버섯 처마·계단 */}
      <path d="M12 0 V-42 H34 V0 Z" fill="#854d0e" stroke="#451a03" strokeWidth={0.9} />
      <path
        d="M16 -24 Q28 -40 42 -26 Q34 -18 16 -24 Z"
        fill="#ea580c"
        stroke="#7c2d12"
        strokeWidth={0.9}
      />
      <ellipse cx={30} cy={-31} rx={3.8} ry={2.4} fill="#fde047" />
      <path d="M14 -12 H30 M14 -8 H30 M14 -4 H30" stroke="#d97706" strokeWidth={1.3} />

      {/* 꼭대기 작은 노란 버섯 망루 */}
      <rect
        x={12}
        y={-90}
        width={12}
        height={18}
        rx={2}
        fill="#fef3c7"
        stroke="#92400e"
        strokeWidth={0.8}
      />
      <path d="M16 -78 V-84 Q18 -87 20 -84 V-78 Z" fill="#451a03" />
      <path
        d="M5 -89 Q8 -106 18 -108 Q28 -106 31 -89 Q18 -92 5 -89 Z"
        fill="#facc15"
        stroke="#a16207"
        strokeWidth={0.95}
        strokeLinejoin="round"
      />
      <ellipse cx={14} cy={-98} rx={3} ry={2} fill="#fef9c3" />
      <ellipse cx={23} cy={-95} rx={2.4} ry={1.7} fill="#fef9c3" />

      {/* 2층 크림 본채 + 큰 빨강-주황 점박이 버섯 지붕 */}
      <path d="M-20 -24 V-56 H18 V-24 Z" fill="#fef3c7" stroke="#a16207" strokeWidth={0.9} />
      {/* 2층 아치 나무 창문 */}
      <path
        d="M-4 -40 V-50 Q2 -56 8 -50 V-40 Z"
        fill="#7dd3fc"
        stroke="#78350f"
        strokeWidth={1.1}
      />
      <path d="M2 -53 V-40 M-4 -45 H8" stroke="#78350f" strokeWidth={0.8} />
      {/* 거대한 빨간-주황 상단 버섯 갓 + 노란 반점 */}
      <path
        d="M-34 -54 Q-32 -84 0 -86 Q30 -84 32 -54 Q16 -59 0 -56 Q-16 -59 -34 -54 Z"
        fill="#dc2626"
        stroke="#7f1d1d"
        strokeWidth={1.1}
        strokeLinejoin="round"
      />
      <path
        d="M-24 -64 Q-12 -80 8 -80 Q20 -78 24 -64 Q8 -70 -24 -64 Z"
        fill="#ea580c"
        opacity={0.75}
      />
      <ellipse cx={-16} cy={-69} rx={5.8} ry={4.2} fill="#facc15" />
      <ellipse cx={4} cy={-78} rx={6.2} ry={4.4} fill="#fde047" />
      <ellipse cx={20} cy={-66} rx={4.6} ry={3.4} fill="#facc15" />
      {/* 갓 꼭대기 작은 갈색 버섯 꼭지 */}
      <path
        d="M-12 -85 Q-10 -97 -1 -98 Q8 -97 10 -85 Z"
        fill="#b45309"
        stroke="#78350f"
        strokeWidth={0.85}
      />

      {/* 1층 정면 아치 현관 + 작은 빨간 버섯 현관 지붕 + 붉은 황금 깃발 둘 */}
      <path d="M-22 0 V-24 H12 V0 Z" fill="#fef3c7" stroke="#a16207" strokeWidth={0.9} />
      <path d="M-12 0 V-16 Q-5 -24 2 -16 V0 Z" fill="#451a03" stroke="#a16207" strokeWidth={1} />
      <path d="M-9 0 L-5 -7 L-1 0 Z" fill="#dc2626" />
      {/* 1층 현관 빨간 점박이 버섯 처마 */}
      <path
        d="M-28 -22 Q-24 -39 -5 -41 Q14 -39 18 -22 Q-5 -26 -28 -22 Z"
        fill="#dc2626"
        stroke="#7f1d1d"
        strokeWidth={1}
        strokeLinejoin="round"
      />
      <ellipse cx={-15} cy={-31} rx={4.2} ry={2.8} fill="#fde047" />
      <ellipse cx={5} cy={-32} rx={3.8} ry={2.5} fill="#facc15" />
      {/* 문 양옆 붉은 황금 문양 깃발 둘 */}
      {[-21, 9].map((fx) => (
        <g key={fx}>
          <path
            d={`M${fx - 4} -21 H${fx + 4} V-6 L${fx} -10 L${fx - 4} -6 Z`}
            fill="#dc2626"
            stroke="#facc15"
            strokeWidth={0.9}
            strokeLinejoin="round"
          />
          <circle cx={fx} cy={-15} r={2} fill="#facc15" />
        </g>
      ))}
      {/* 오른쪽 초록 잎사귀 전경 마무리 */}
      <circle cx={20} cy={-48} r={9} fill="#22c55e" />
      <circle cx={28} cy={-40} r={7.5} fill="#4ade80" />
    </g>
  )
}

/**
 * 페리온 전사의 성전·바위 절벽 (메이플스토리 102000000 대표 랜드마크 재현):
 * 고대 전사 부조가 새겨진 거대한 사암 신전과 계단, 바위 절벽 위 붉은 말 무늬 원뿔 천막과 엇갈린 도끼 문장
 */
export function TotemGate({ scene }: { scene: Scene }): React.JSX.Element {
  const probeHalf = Math.min(54, Math.round(scene.width * 0.16))
  const x = flattestX(scene, 0.62, 0.84, probeHalf)
  const ground = highestGround(scene, x - probeHalf, x + probeHalf) + 2
  const scale = fitScale(ground, 118, 1.04)
  const moundFoot = Math.max(
    6,
    (lowestGround(scene, x - probeHalf, x + probeHalf) + 6 - ground) / scale
  )
  return (
    <g transform={`translate(${x.toFixed(1)} ${ground.toFixed(1)}) scale(${scale.toFixed(3)})`}>
      {/* 아래 사암 절벽 언덕 받침 */}
      <path d={`M-54 ${moundFoot} Q-50 3 -46 -4 L46 -4 Q50 3 54 ${moundFoot} Z`} fill="#b88855" />
      {/* 뒤쪽 높게 솟은 각진 황토 사암 바위 봉우리 */}
      <path
        d="M-46 0 L-44 -54 L-32 -66 L-12 -64 L-6 -96 L12 -106 L32 -98 L40 -58 L48 -44 L48 0 Z"
        fill="#d9a66c"
        stroke="#6b3e18"
        strokeWidth={1}
        strokeLinejoin="round"
      />
      {/* 바위 절벽 각진 그늘면 */}
      <path
        d="M12 -106 L32 -98 L40 -58 L48 -44 L48 0 H28 L26 -46 L18 -88 Z M-44 -54 L-30 -50 L-28 -18 L-46 0 Z"
        fill="#b0763d"
      />
      <path
        d="M-32 -66 L-24 -42 M-6 -96 L4 -66 M24 -88 L16 -54"
        stroke="#7c471b"
        strokeWidth={1.1}
        fill="none"
      />

      {/* 바위 위쪽 페리온 원뿔 천막 둘 (붉은 말·톱니 무늬) */}
      {[
        { cx: -26, baseY: -64, s: 0.9 },
        { cx: -10, baseY: -64, s: 0.78 }
      ].map(({ cx, baseY, s }) => (
        <g key={cx} transform={`translate(${cx} ${baseY}) scale(${s})`}>
          <path
            d="M-3 -25 L2 -15 M3 -25 L-2 -15"
            stroke="#5c2e0e"
            strokeWidth={1.4}
            strokeLinecap="round"
          />
          <path
            d="M-12 0 L0 -21 L12 0 Z"
            fill="#f5e6c4"
            stroke="#854d0e"
            strokeWidth={0.9}
            strokeLinejoin="round"
          />
          <path d="M-9 -5 H9" stroke="#991b1b" strokeWidth={2.2} />
          <path
            d="M-6 -10 l2 -2 l2 2 l2 -2 l2 2 l2 -2"
            stroke="#b91c1c"
            strokeWidth={1}
            fill="none"
          />
          <path d="M-3 0 L0 -8 L3 0 Z" fill="#451a03" />
        </g>
      ))}

      {/* 꼭대기 마른 고목 실루엣 */}
      <path
        d="M16 -102 L14 -112 M15 -107 L8 -113 M15 -108 L22 -114"
        stroke="#451a03"
        strokeWidth={2}
        strokeLinecap="round"
        fill="none"
      />

      {/* 전사의 성전 사암 석조 정면 + 고대 부조 + 엇갈린 도끼 문장 */}
      <rect
        x={-26}
        y={-48}
        width={52}
        height={48}
        rx={1}
        fill="#e2be8d"
        stroke="#6b3e18"
        strokeWidth={1.1}
      />
      {/* 양옆 고대 석조 부조 무늬 */}
      <path
        d="M-22 -42 H-12 V-28 H-22 Z M12 -42 H22 V-28 H12 Z M-20 -38 H-14 M-20 -33 H-14 M14 -38 H20 M14 -33 H20 M-22 -22 H-13 V-4 M13 -22 H22 V-4"
        fill="none"
        stroke="#9a6430"
        strokeWidth={1.1}
      />
      {/* 성전 상단 엇갈린 전사 도끼 + 황금 방패 문장 */}
      <path
        d="M-8 -45 L8 -33 M8 -45 L-8 -33"
        stroke="#64748b"
        strokeWidth={2}
        strokeLinecap="round"
      />
      <circle cx={0} cy={-38} r={5.2} fill="#eab308" stroke="#713f12" strokeWidth={1} />
      <circle cx={0} cy={-38} r={2.4} fill="#991b1b" />
      {/* 돌문 & 양쪽 사암 계단 */}
      <rect
        x={-10}
        y={-26}
        width={20}
        height={26}
        fill="#a87c4b"
        stroke="#5c3312"
        strokeWidth={1}
      />
      <path
        d="M0 -26 V0 M-7 -20 H-2 M2 -20 H7 M-7 -12 H-2 M2 -12 H7"
        stroke="#5c3312"
        strokeWidth={0.95}
      />
      <path
        d="M-38 0 L-34 -8 H-26 V0 Z M26 0 V-8 H34 L38 0 Z"
        fill="#c89458"
        stroke="#6b3e18"
        strokeWidth={0.85}
      />
    </g>
  )
}

/**
 * 커닝시티 퓨전바 재즈 & 공사장 G-5 크레인 (메이플스토리 103000000 중앙 랜드마크 재현):
 * 어두운 벽돌 건물 위 옥상 물탱크·Jazz 간판·빨강/파랑 줄무늬 차양·청록 색소폰 & 핑크 칵테일 네온, 뒤로 G-5 주황 철골 크레인
 */
export function KerningTower({ scene }: { scene: Scene }): React.JSX.Element {
  const ids = useId().replace(/:/g, '')
  const neonId = `pet-kc-neon-${ids}`
  const probeHalf = Math.min(54, Math.round(scene.width * 0.16))
  const x = flattestX(scene, 0.58, 0.82, probeHalf)
  const ground = highestGround(scene, x - probeHalf, x + probeHalf) + 2
  const scale = fitScale(ground, 114, 1.05)
  const moundFoot = Math.max(
    6,
    (lowestGround(scene, x - probeHalf, x + probeHalf) + 6 - ground) / scale
  )
  // 좁은 카드에서는 크레인 가로 팔 길이를 줄여 왼쪽 제목 영역을 침범하지 않게 한다
  const craneArmLeft = scene.width < 340 ? -56 : -72
  const craneArmWidth = -12 - craneArmLeft
  return (
    <g transform={`translate(${x.toFixed(1)} ${ground.toFixed(1)}) scale(${scale.toFixed(3)})`}>
      <defs>
        <radialGradient id={neonId}>
          <stop offset="0%" stopColor="#67e8f9" stopOpacity={0.55} />
          <stop offset="100%" stopColor="#67e8f9" stopOpacity={0} />
        </radialGradient>
      </defs>

      {/* 아래 붉은 벽돌 기초 받침 */}
      <path d={`M-48 ${moundFoot} Q-46 3 -44 -2 H44 Q46 3 48 ${moundFoot} Z`} fill="#7c4328" />

      {/* 뒤쪽 커닝시티 G-5 공사장 주황 철골 크레인 */}
      <g opacity={0.9}>
        <rect
          x={-46}
          y={-74}
          width={10}
          height={74}
          fill="#9a4a1a"
          stroke="#431407"
          strokeWidth={0.8}
        />
        <path
          d="M-46 -70 L-36 -62 L-46 -54 L-36 -46 L-46 -38 L-36 -30 L-46 -22 L-36 -14"
          stroke="#fb923c"
          strokeWidth={1.1}
          fill="none"
        />
        {/* 크레인 상부 회색 조종실 캐빈 */}
        <path
          d="M-50 -74 L-44 -92 H-24 L-20 -70 L-34 -70 L-36 -74 Z"
          fill="#94a3b8"
          stroke="#334155"
          strokeWidth={0.9}
          strokeLinejoin="round"
        />
        <rect x={-32} y={-84} width={9} height={9} fill="#334155" />
        {/* 길게 뻗은 수평 격자 크레인 팔 + 갈고리 */}
        <rect
          x={craneArmLeft}
          y={-104}
          width={craneArmWidth}
          height={4.5}
          fill="#78350f"
          stroke="#451a03"
          strokeWidth={0.7}
        />
        <path
          d={`M${craneArmLeft + 2} -104 L${craneArmLeft + 8} -99.5 L${craneArmLeft + 14} -104 L${craneArmLeft + 20} -99.5 L${craneArmLeft + 26} -104 L${craneArmLeft + 32} -99.5 L${craneArmLeft + 38} -104`}
          stroke="#f59e0b"
          strokeWidth={0.85}
          fill="none"
        />
        <path d={`M${craneArmLeft + 8} -99.5 V-68`} stroke="#cbd5e1" strokeWidth={0.8} />
      </g>

      {/* 왼쪽 작은 니오라 병원 / 지하철 입구 */}
      <g transform="translate(34 0)">
        <rect
          x={-12}
          y={-20}
          width={24}
          height={20}
          fill="#cbd5e1"
          stroke="#334155"
          strokeWidth={0.85}
        />
        <rect
          x={-14}
          y={-25}
          width={28}
          height={6}
          rx={1}
          fill="#2563eb"
          stroke="#1e3a8a"
          strokeWidth={0.8}
        />
        <path d="M-9 -22 H9" stroke="#e0f2fe" strokeWidth={1.3} strokeLinecap="round" />
        <rect x={-8} y={-14} width={16} height={14} fill="#1e293b" />
        <path d="M-8 -9 H8 M-8 -4 H8" stroke="#64748b" strokeWidth={0.8} />
      </g>

      {/* 중앙 메인 건물: Fusion Bar Jazz (어두운 콘크리트·벽돌 3층 + 외벽 계단) */}
      <rect
        x={-24}
        y={-68}
        width={44}
        height={68}
        fill="#374151"
        stroke="#111827"
        strokeWidth={1}
      />
      <rect
        x={-24}
        y={-28}
        width={30}
        height={28}
        fill="#5c3624"
        stroke="#1f2937"
        strokeWidth={0.8}
      />
      {/* 오른쪽 외벽 철제 계단 */}
      <path d="M8 -62 H22 V0 H8 Z" fill="#1f2937" stroke="#111827" strokeWidth={0.8} />
      <path
        d="M9 -56 L21 -46 M21 -42 L9 -32 M9 -28 L21 -18 M21 -14 L9 -4"
        stroke="#9ca3af"
        strokeWidth={1.6}
        strokeLinecap="round"
      />
      {/* 옥상 나무 물탱크 */}
      <rect
        x={6}
        y={-84}
        width={11}
        height={11}
        rx={1.5}
        fill="#854d0e"
        stroke="#451a03"
        strokeWidth={0.8}
      />
      <path
        d="M5 -84 L11.5 -89 L18 -84 Z M8 -73 V-68 M15 -73 V-68"
        fill="#713f12"
        stroke="#451a03"
        strokeWidth={0.8}
      />

      {/* 옥상 대형 조명 간판 (Jazz) */}
      <rect
        x={-23}
        y={-95}
        width={24}
        height={25}
        rx={1.5}
        fill="#1e1b24"
        stroke="#facc15"
        strokeWidth={1.2}
      />
      <circle cx={-11} cy={-85} r={4.5} fill="none" stroke="#fef08a" strokeWidth={0.9} />
      <path d="M-19 -76 H-3" stroke="#facc15" strokeWidth={2.2} strokeLinecap="round" />
      <path d="M-21 -97 H-1" stroke="#fde68a" strokeWidth={1.8} strokeDasharray="2 3" />

      {/* 2층 빨강-흰색 / 파랑-흰색 줄무늬 차양 + 도적 단검·약국 십자 간판 */}
      <rect
        x={-23}
        y={-56}
        width={15}
        height={5}
        fill="#dc2626"
        stroke="#7f1d1d"
        strokeWidth={0.6}
      />
      <path d="M-20 -56 V-51 M-15 -56 V-51 M-10 -56 V-51" stroke="#ffffff" strokeWidth={1.8} />
      <rect
        x={-7}
        y={-56}
        width={14}
        height={5}
        fill="#2563eb"
        stroke="#1e3a8a"
        strokeWidth={0.6}
      />
      <path d="M-4 -56 V-51 M1 -56 V-51 M5 -56 V-51" stroke="#ffffff" strokeWidth={1.8} />
      <circle cx={0} cy={-62} r={4} fill="#f8fafc" stroke="#15803d" strokeWidth={0.9} />
      <path d="M0 -64.5 V-59.5 M-2.5 -62 H2.5" stroke="#22c55e" strokeWidth={1.5} />
      <path
        d="M-19 -64 L-12 -60 M-12 -64 L-19 -60"
        stroke="#e2e8f0"
        strokeWidth={1.4}
        strokeLinecap="round"
      />

      {/* 1층 재즈바 검은 차양 + 아치 출입구 + 청록 색소폰 & 핑크 칵테일 네온사인 */}
      <path d="M-27 -34 H8 L5 -28 H-24 Z" fill="#1e293b" stroke="#94a3b8" strokeWidth={0.8} />
      <path d="M-15 0 V-18 Q-9 -25 -3 -18 V0 Z" fill="#1c1917" stroke="#f472b6" strokeWidth={1} />
      <path d="M-12 0 V-15 H-6 V0 Z" fill="#92400e" />
      {/* 청록 색소폰 네온사인 */}
      <circle cx={-23} cy={-16} r={9} fill={`url(#${neonId})`} />
      <path
        d="M-21 -25 V-14 Q-21 -10 -25 -10 Q-28 -10 -27 -14 Q-26 -16 -24 -16"
        fill="none"
        stroke="#22d3ee"
        strokeWidth={2}
        strokeLinecap="round"
      />
      {/* 핑크 칵테일 네온사인 */}
      <path
        d="M-1 -20 H7 L3 -14 Z M3 -14 V-9 M1 -9 H5"
        fill="none"
        stroke="#f472b6"
        strokeWidth={1.3}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </g>
  )
}

/**
 * 엘나스 장로의 관저 (메이플스토리 211000000 중앙 랜드마크 재현):
 * 눈 덮인 회갈색 바위 봉우리 위에 솟은 두 개의 붉은 지붕 목조 첨탑, 처마에 매달린 황금 별, 돌계단과 전사의 방패·검 문장
 */
export function SnowLodge({ scene }: { scene: Scene }): React.JSX.Element {
  const ids = useId().replace(/:/g, '')
  const rockId = `pet-en-rock-${ids}`
  const probeHalf = Math.min(54, Math.round(scene.width * 0.16))
  const x = flattestX(scene, 0.6, 0.84, probeHalf)
  const ground = highestGround(scene, x - probeHalf, x + probeHalf) + 2
  const scale = fitScale(ground, 120, 1.04)
  const moundFoot = Math.max(
    6,
    (lowestGround(scene, x - probeHalf, x + probeHalf) + 6 - ground) / scale
  )

  return (
    <g transform={`translate(${x.toFixed(1)} ${ground.toFixed(1)}) scale(${scale.toFixed(3)})`}>
      <defs>
        <linearGradient id={rockId} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#d6cab8" />
          <stop offset="55%" stopColor="#a89882" />
          <stop offset="100%" stopColor="#6e6253" />
        </linearGradient>
      </defs>

      {/* 아래쪽 눈 덮인 회청색 암석 받침 */}
      <path d={`M-52 ${moundFoot} Q-46 3 -38 -2 H38 Q46 3 52 ${moundFoot} Z`} fill="#adbccf" />
      <path d="M-40 -2 H40" stroke="#f8fafc" strokeWidth={3.6} strokeLinecap="round" />

      {/* 뒤쪽 눈 덮인 전나무 둘 (관저 왼쪽) */}
      {[
        { tx: -36, ty: -4, s: 1.05 },
        { tx: -24, ty: -10, s: 0.9 }
      ].map(({ tx, ty, s }) => (
        <g key={tx} transform={`translate(${tx} ${ty}) scale(${s})`}>
          <path
            d="M0 -34 L-12 -18 H-6 L-14 -8 H-7 L-15 2 H15 L7 -8 H14 L6 -18 H12 Z"
            fill="#14532d"
          />
          <path
            d="M0 -34 L-7 -24 Q0 -21 7 -24 Z M-9 -17 Q0 -13 9 -17 L5 -21 H-5 Z M-11 -7 Q0 -3 11 -7 L6 -11 H-6 Z"
            fill="#f8fafc"
          />
        </g>
      ))}

      {/* 관저를 떠받치는 눈 덮인 바위 봉우리 */}
      <path
        d="M-28 0 L-22 -24 L-32 -30 L-16 -44 L-10 -70 L10 -74 L24 -42 L34 -24 L26 0 Z"
        fill={`url(#${rockId})`}
        stroke="#574d41"
        strokeWidth={0.95}
        strokeLinejoin="round"
      />
      {/* 바위 위에 두껍게 쌓인 눈 */}
      <path
        d="M-30 -28 Q-18 -34 -6 -28 Q4 -23 14 -28 Q26 -32 32 -24 Q18 -18 2 -21 Q-16 -17 -30 -28 Z M-24 -6 Q-12 -15 -2 -6 Q6 -12 14 -6 V2 H-24 Z"
        fill="#f8fafc"
        stroke="#cbd5e1"
        strokeWidth={0.75}
      />

      {/* 중앙 돌 굴뚝 */}
      <rect
        x={-5}
        y={-101}
        width={8}
        height={24}
        fill="#cbd5e1"
        stroke="#475569"
        strokeWidth={0.8}
      />
      <rect
        x={-6.5}
        y={-103}
        width={11}
        height={3.5}
        rx={0.8}
        fill="#f8fafc"
        stroke="#94a3b8"
        strokeWidth={0.65}
      />

      {/* 왼쪽 기울어진 높은 첨탑 (노란 세로 문장창 + 붉은 지붕 + 눈 + 처마 황금 별) */}
      <g transform="translate(-14 -56) rotate(-10)">
        <rect
          x={-11}
          y={-32}
          width={18}
          height={34}
          fill="#e8d6b3"
          stroke="#5c3a1a"
          strokeWidth={0.95}
        />
        <path d="M-11 -32 V2 M7 -32 V2 M-11 -14 H7" stroke="#78350f" strokeWidth={1.3} />
        {/* 노란 세로 문장 장식 */}
        <rect
          x={-7}
          y={-28}
          width={9}
          height={18}
          rx={1.2}
          fill="#facc15"
          stroke="#854d0e"
          strokeWidth={0.85}
        />
        <circle cx={-2.5} cy={-22} r={2.2} fill="#fef9c3" />
        <path d="M-2.5 -18 V-12" stroke="#854d0e" strokeWidth={1.2} />
        {/* 붉은 지붕 + 두꺼운 흰 눈 */}
        <path
          d="M-14 -31 L-2 -52 L11 -31 Z"
          fill="#b91c1c"
          stroke="#450a0a"
          strokeWidth={0.9}
          strokeLinejoin="round"
        />
        <path
          d="M-15 -31 L-2 -54 L12 -31 Q5 -34 -2 -44 Q-8 -35 -15 -31 Z"
          fill="#ffffff"
          stroke="#cbd5e1"
          strokeWidth={0.75}
        />
        {/* 왼쪽 돌출 목조 발코니 + 황금 별 장식 */}
        <rect
          x={-15}
          y={-10}
          width={22}
          height={15}
          fill="#d4b483"
          stroke="#5c3a1a"
          strokeWidth={0.9}
        />
        <rect
          x={-11}
          y={-6}
          width={6}
          height={7}
          fill="#fde047"
          stroke="#78350f"
          strokeWidth={0.75}
        />
        <path d="M-18 -9 L-4 -20 L10 -9 Z" fill="#b91c1c" stroke="#450a0a" strokeWidth={0.85} />
        <path d="M-19 -9 L-4 -22 L11 -9 Q-4 -14 -19 -9 Z" fill="#ffffff" />
        <circle cx={-16} cy={-4} r={2} fill="#facc15" />
        <circle cx={8} cy={-4} r={2} fill="#facc15" />
      </g>

      {/* 중앙-오른쪽 가장 높은 본탑 (목조 X자 격자 + 빨간 피라미드 지붕 + 흰 눈) */}
      <g transform="translate(8 -62)">
        <rect
          x={-8}
          y={-36}
          width={16}
          height={38}
          fill="#d6b98c"
          stroke="#5c3a1a"
          strokeWidth={0.95}
        />
        <path
          d="M-8 -36 L8 -20 M8 -36 L-8 -20 M-8 -18 L8 -2 M8 -18 L-8 -2 M-8 -18 H8"
          stroke="#78350f"
          strokeWidth={1.15}
        />
        <path
          d="M-11 -35 L0 -52 L11 -35 Z"
          fill="#dc2626"
          stroke="#7f1d1d"
          strokeWidth={0.9}
          strokeLinejoin="round"
        />
        <path
          d="M-12 -35 L0 -54 L12 -35 Q6 -39 0 -46 Q-6 -39 -12 -35 Z"
          fill="#ffffff"
          stroke="#cbd5e1"
          strokeWidth={0.75}
        />
      </g>

      {/* 오른쪽 중간 작은 빨간 지붕 포탑 + 처마 황금 별 */}
      <g transform="translate(22 -52) rotate(12)">
        <rect
          x={-7}
          y={-18}
          width={14}
          height={20}
          fill="#e5cca0"
          stroke="#5c3a1a"
          strokeWidth={0.85}
        />
        <circle cx={0} cy={-10} r={3} fill="#fde047" stroke="#78350f" strokeWidth={0.75} />
        <path d="M-9 -17 L0 -32 L9 -17 Z" fill="#dc2626" stroke="#7f1d1d" strokeWidth={0.85} />
        <path
          d="M-10 -17 L0 -34 L10 -17 Q0 -23 -10 -17 Z"
          fill="#ffffff"
          stroke="#cbd5e1"
          strokeWidth={0.7}
        />
        <circle cx={8} cy={-12} r={2} fill="#facc15" />
      </g>

      {/* 앞쪽 중앙-오른쪽 본관 목조 입구 + 빨간 눈 지붕 + 돌계단 */}
      <rect
        x={4}
        y={-38}
        width={22}
        height={26}
        fill="#c49e68"
        stroke="#5c3a1a"
        strokeWidth={0.95}
      />
      <path d="M4 -26 H26 M15 -38 V-12" stroke="#78350f" strokeWidth={1.1} />
      <rect
        x={11}
        y={-23}
        width={10}
        height={12}
        rx={1}
        fill="#451a03"
        stroke="#78350f"
        strokeWidth={0.85}
      />
      {/* 본관 앞 눈 덮인 붉은 지붕 */}
      <path d="M-6 -36 L15 -50 L32 -36 Z" fill="#b91c1c" stroke="#450a0a" strokeWidth={0.9} />
      <path
        d="M-8 -36 Q6 -48 16 -52 L33 -36 Q16 -41 -8 -36 Z"
        fill="#ffffff"
        stroke="#cbd5e1"
        strokeWidth={0.75}
      />
      {/* 돌계단 */}
      <path d="M10 -11 H26 L30 0 H14 Z" fill="#64748b" stroke="#334155" strokeWidth={0.8} />
      <path d="M12 -8 H27 M13 -4 H28" stroke="#cbd5e1" strokeWidth={1.1} />

      {/* 엘나스 관저 정면의 전사 방패·검 문장 */}
      <g transform="translate(2 -23)">
        <path
          d="M-6 -7 H6 V0 Q6 6 0 9 Q-6 6 -6 0 Z"
          fill="#334155"
          stroke="#eab308"
          strokeWidth={1.2}
        />
        <path d="M0 -6 V7 M-3.5 -1 H3.5" stroke="#e2e8f0" strokeWidth={1.4} strokeLinecap="round" />
      </g>
    </g>
  )
}

/**
 * 오르비스 날개 달린 하늘섬 탑 (메이플스토리 200000000 대표 랜드마크 재현):
 * 꽃덩굴이 늘어진 공중 바위섬 위의 장미빛 곡선 고깔 첨탑·하늘색 기와 오두막·분홍 돔 정자,
 * 지붕 꼭대기마다 활짝 펼친 하얀 깃털 천사 날개와 매달린 은빛 등불
 */
export function OrbisTower({ scene }: { scene: Scene }): React.JSX.Element {
  const ids = useId().replace(/:/g, '')
  const pinkRoofId = `pet-ob-pink-${ids}`
  const blueRoofId = `pet-ob-blue-${ids}`
  const probeHalf = Math.min(54, Math.round(scene.width * 0.16))
  const x = flattestX(scene, 0.62, 0.84, probeHalf)
  const ground = highestGround(scene, x - probeHalf, x + probeHalf) + 2
  const scale = fitScale(ground, 130, 1.02)

  /** 풍성한 깃털이 겹친 메이플 오르비스 천사 날개 */
  const angelWings = (cx: number, cy: number, s: number): React.ReactNode => (
    <g transform={`translate(${cx} ${cy}) scale(${s})`}>
      {([-1, 1] as const).map((dir) => (
        <g key={dir} transform={`scale(${dir} 1)`}>
          <path
            d="M1 0 Q8 -2 19 -14 Q15 -8 17 -19 Q11 -11 12 -22 Q6 -12 5 -18 Q2 -8 1 -4 Z"
            fill="#ffffff"
            stroke="#94a3b8"
            strokeWidth={0.85}
            strokeLinejoin="round"
          />
          <path
            d="M3 -2 Q10 -6 16 -13 M3 -4 Q9 -9 12 -17"
            fill="none"
            stroke="#cbd5e1"
            strokeWidth={0.75}
            strokeLinecap="round"
          />
        </g>
      ))}
    </g>
  )

  /** 바위 밑동 + 늘어진 분홍 꽃덩굴 */
  const floatingRock = (cx: number, topY: number, half: number, depth: number): React.ReactNode => (
    <g>
      <path
        d={`M${cx - half} ${topY} L${cx - half * 0.72} ${topY + depth * 0.62} L${cx - half * 0.25} ${topY + depth} L${cx + half * 0.18} ${topY + depth * 0.72} L${cx + half * 0.65} ${topY + depth * 0.84} L${cx + half} ${topY} Z`}
        fill="#a8987e"
        stroke="#6b5e4a"
        strokeWidth={0.8}
        strokeLinejoin="round"
      />
      <path
        d={`M${cx - half * 0.35} ${topY + 2} L${cx - half * 0.22} ${topY + depth * 0.75} M${cx + half * 0.28} ${topY + 2} L${cx + half * 0.36} ${topY + depth * 0.68}`}
        stroke="#786b56"
        strokeWidth={0.85}
        fill="none"
      />
      <ellipse
        cx={cx}
        cy={topY}
        rx={half + 1.5}
        ry={3.2}
        fill="#84cc16"
        stroke="#4d7c0f"
        strokeWidth={0.75}
      />
      {/* 늘어진 분홍 꽃덩굴 */}
      <path
        d={`M${cx - half * 0.3} ${topY + 2} Q${cx - half * 0.42} ${topY + depth * 0.8} ${cx - half * 0.24} ${topY + depth + 8}`}
        fill="none"
        stroke="#4d7c0f"
        strokeWidth={1.1}
      />
      <circle cx={cx - half * 0.34} cy={topY + depth * 0.5} r={1.6} fill="#f472b6" />
      <circle cx={cx - half * 0.26} cy={topY + depth * 0.92} r={1.5} fill="#fbcfe8" />
    </g>
  )

  return (
    <g transform={`translate(${x.toFixed(1)} ${ground.toFixed(1)}) scale(${scale.toFixed(3)})`}>
      <defs>
        <linearGradient id={pinkRoofId} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#fb7185" />
          <stop offset="55%" stopColor="#e11d48" />
          <stop offset="100%" stopColor="#9f1239" />
        </linearGradient>
        <linearGradient id={blueRoofId} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#7dd3fc" />
          <stop offset="55%" stopColor="#0284c7" />
          <stop offset="100%" stopColor="#075985" />
        </linearGradient>
      </defs>

      {/* 오른쪽 상단 떠 있는 분홍 돔 날개 정자 (은빛 등불·파란 보석 구슬·큰 천사 날개) */}
      <g transform="translate(36 -56)">
        <path d="M-5 6 L0 20 L5 6 Z" fill="#94a3b8" stroke="#475569" strokeWidth={0.75} />
        <ellipse cx={0} cy={4} rx={13} ry={3.5} fill="#e11d48" stroke="#881337" strokeWidth={0.8} />
        <ellipse cx={0} cy={2.6} rx={11.5} ry={2.4} fill="#fdf2f8" />
        {/* 기둥과 측면 은빛 등불 */}
        <path d="M-8 2 V-16 M8 2 V-16 M0 2 V-16" stroke="#e2e8f0" strokeWidth={1.6} />
        <path
          d="M-11 -14 Q-19 -14 -20 -20 M11 -14 Q19 -14 20 -20"
          fill="none"
          stroke="#94a3b8"
          strokeWidth={1.1}
        />
        <path
          d="M-22 -20 H-18 L-20 -26 Z M18 -20 H22 L20 -26 Z"
          fill="#cbd5e1"
          stroke="#475569"
          strokeWidth={0.65}
        />
        {/* 분홍 돔 지붕 + 날개 + 파란 구슬 */}
        <path
          d="M-14 -14 Q-12 -30 0 -33 Q12 -30 14 -14 Q0 -17 -14 -14 Z"
          fill={`url(#${pinkRoofId})`}
          stroke="#881337"
          strokeWidth={0.85}
        />
        <rect x={-13} y={-15.5} width={26} height={2.5} rx={1} fill="#facc15" />
        {angelWings(0, -33, 1.05)}
        <path d="M0 -33 V-41" stroke="#64748b" strokeWidth={1.2} />
        <circle cx={0} cy={-42.5} r={2.3} fill="#38bdf8" stroke="#1e3a8a" strokeWidth={0.65} />
      </g>

      {/* 왼쪽 떠 있는 하늘색 날개 오두막 (바위섬 + 둥근 수레바퀴 창 + 하늘색 기와 지붕 + 날개) */}
      <g transform="translate(-38 -24)">
        {floatingRock(0, 0, 20, 18)}
        <path
          d="M-15 0 Q-16 -14 -12 -22 H12 Q16 -14 15 0 Z"
          fill="#fef3c7"
          stroke="#a16207"
          strokeWidth={0.85}
        />
        {/* 원형 나무창과 파란 아치 문 */}
        <circle cx={-4} cy={-10} r={5.4} fill="#334155" stroke="#a16207" strokeWidth={1.1} />
        <path d="M-4 -15 V-5 M-9 -10 H1" stroke="#cbd5e1" strokeWidth={0.9} />
        <path d="M4 0 V-11 Q8 -15 11 -11 V0 Z" fill="#0284c7" stroke="#0c4a6e" strokeWidth={0.8} />
        {/* 하늘색 층층 기와 지붕 */}
        <path
          d="M-21 -21 Q-12 -32 -4 -41 H4 Q12 -32 21 -21 Q0 -24 -21 -21 Z"
          fill={`url(#${blueRoofId})`}
          stroke="#0c4a6e"
          strokeWidth={0.9}
          strokeLinejoin="round"
        />
        <path
          d="M-15 -26 H15 M-11 -32 H11 M-7 -37 H7"
          stroke="#bae6fd"
          strokeWidth={0.85}
          opacity={0.7}
        />
        {angelWings(0, -40, 0.92)}
      </g>

      {/* 중앙 메인 공중 바위섬 + 장미빛 곡선 고깔 첨탑 + 큰 천사 날개 */}
      <g transform="translate(0 -30)">
        {floatingRock(0, 0, 26, 22)}
        {/* 둥근 크림 탑신 + 분홍 아치 문 + 측면 작은 굴뚝 */}
        <path
          d="M-16 0 Q-18 -17 -13 -28 H13 Q18 -17 16 0 Z"
          fill="#fef9e7"
          stroke="#a89060"
          strokeWidth={0.95}
        />
        <path d="M-17 -1 H17" stroke="#facc15" strokeWidth={2.2} strokeLinecap="round" />
        <path d="M-7 0 V-14 Q0 -21 7 -14 V0 Z" fill="#f9a8d4" stroke="#9d174d" strokeWidth={0.9} />
        <path d="M-4.5 0 V-12 Q0 -17 4.5 -12 V0 Z" fill="#881337" />
        <circle cx={-11} cy={-14} r={2.2} fill="#38bdf8" stroke="#a89060" strokeWidth={0.7} />
        <circle cx={11} cy={-14} r={2.2} fill="#38bdf8" stroke="#a89060" strokeWidth={0.7} />
        {/* 장미빛 곡선 고깔 첨탑 + 작은 굴뚝 */}
        <path
          d="M10 -34 L16 -46 L21 -44 L15 -30 Z"
          fill="#fda4af"
          stroke="#9f1239"
          strokeWidth={0.75}
        />
        <path
          d="M-24 -27 Q-12 -46 -4 -66 H4 Q10 -46 24 -27 Q0 -31 -24 -27 Z"
          fill={`url(#${pinkRoofId})`}
          stroke="#881337"
          strokeWidth={0.95}
          strokeLinejoin="round"
        />
        <path
          d="M-18 -34 Q0 -38 18 -34 M-13 -43 Q0 -46 13 -43 M-8 -52 Q0 -55 8 -52 M-5 -60 H5"
          fill="none"
          stroke="#fecdd3"
          strokeWidth={0.9}
          opacity={0.7}
        />
        <rect
          x={-5.5}
          y={-68}
          width={11}
          height={3.5}
          rx={1}
          fill="#facc15"
          stroke="#a16207"
          strokeWidth={0.65}
        />
        {angelWings(0, -68, 1.18)}
      </g>
    </g>
  )
}

/** 오르비스 구름 바다: 카드 아래쪽을 덮는 뭉게구름 (지면이 구름 위에 떠 있는 섬처럼 보인다) */
export function CloudSea({ scene }: { scene: Scene }): React.JSX.Element {
  const unit = Math.max(0.45, Math.min(1, scene.bottom / 190))
  const row = (salt: number, lift: number, size: number): React.ReactNode[] => {
    const puffs: React.ReactNode[] = []
    const step = 22 * unit
    for (
      let index = 0, x = (-8 + (salt % 2) * 11) * unit;
      x < scene.width + 20;
      index += 1, x += step
    ) {
      puffs.push(
        <circle
          key={index}
          cx={x}
          cy={scene.bottom + 3 * unit - (lift + seeded(index, salt) * 4) * unit}
          r={(size + seeded(index, salt + 1) * 6) * unit}
        />
      )
    }
    return puffs
  }
  return (
    <g>
      <g fill="#e0f2fe" opacity={0.85}>
        {row(83, 8, 11)}
      </g>
      <g fill="#ffffff" opacity={0.95}>
        {row(84, 0, 10)}
      </g>
    </g>
  )
}

/**
 * 마가티아 제뉴미스트·알카드노 협회 (메이플스토리 261000000 대표 랜드마크 재현):
 * 왼쪽은 보라 마법 결정과 뾰족 지붕·주황 깃발의 제뉴미스트, 오른쪽은 거대한 원형 증기 보일러·굴뚝·풍차의 알카드노 협회
 */
export function AlchemyLab({ scene }: { scene: Scene }): React.JSX.Element {
  const ids = useId().replace(/:/g, '')
  const crystalGlowId = `pet-mg-glow-${ids}`
  const boilerId = `pet-mg-boiler-${ids}`
  const probeHalf = Math.min(54, Math.round(scene.width * 0.16))
  const x = flattestX(scene, 0.6, 0.84, probeHalf)
  const ground = highestGround(scene, x - probeHalf, x + probeHalf) + 2
  const scale = fitScale(ground, 114, 1.05)
  const moundFoot = Math.max(
    6,
    (lowestGround(scene, x - probeHalf, x + probeHalf) + 6 - ground) / scale
  )

  return (
    <g transform={`translate(${x.toFixed(1)} ${ground.toFixed(1)}) scale(${scale.toFixed(3)})`}>
      <defs>
        <radialGradient id={crystalGlowId}>
          <stop offset="0%" stopColor="#e879f9" stopOpacity={0.75} />
          <stop offset="100%" stopColor="#a855f7" stopOpacity={0} />
        </radialGradient>
        <radialGradient id={boilerId} cx="38%" cy="35%">
          <stop offset="0%" stopColor="#94a3b8" />
          <stop offset="65%" stopColor="#475569" />
          <stop offset="100%" stopColor="#1e293b" />
        </radialGradient>
      </defs>

      {/* 아래 어두운 돌벽돌 기초 받침 */}
      <path d={`M-54 ${moundFoot} L-48 -2 H48 L54 ${moundFoot} Z`} fill="#3f3d56" />

      {/* 왼쪽: 제뉴미스트 협회 (고딕 뾰족 첨탑 + 빛나는 보라 수정 + 주황 연금술 휘장) */}
      <g transform="translate(-26 0)">
        {/* 본관 고딕 석조 건물 */}
        <rect
          x={-20}
          y={-50}
          width={36}
          height={50}
          fill="#6b6378"
          stroke="#2d2638"
          strokeWidth={0.95}
        />
        {/* 왼쪽 보조 포탑 */}
        <rect
          x={-26}
          y={-44}
          width={10}
          height={24}
          fill="#574f63"
          stroke="#2d2638"
          strokeWidth={0.85}
        />
        <path d="M-28 -44 L-21 -66 L-14 -44 Z" fill="#3b314a" stroke="#1e1828" strokeWidth={0.85} />
        {/* 중앙 높은 고딕 뾰족 지붕 첨탑 */}
        <rect
          x={-10}
          y={-76}
          width={18}
          height={28}
          fill="#776d85"
          stroke="#2d2638"
          strokeWidth={0.9}
        />
        <path
          d="M-13 -75 L-1 -104 L11 -75 Z"
          fill="#3b314a"
          stroke="#1e1828"
          strokeWidth={0.95}
          strokeLinejoin="round"
        />
        <path d="M-1 -104 V-110" stroke="#c084fc" strokeWidth={1.2} />
        {/* 스테인드글라스 아치 창문 */}
        <path
          d="M-5 -54 V-68 Q-1 -73 3 -68 V-54 Z"
          fill="#fef08a"
          stroke="#4c1d95"
          strokeWidth={0.75}
        />
        <path
          d="M-14 -24 V-36 Q-10 -41 -6 -36 V-24 Z"
          fill="#fef08a"
          stroke="#4c1d95"
          strokeWidth={0.75}
        />
        <path
          d="M2 -24 V-36 Q6 -41 10 -36 V-24 Z"
          fill="#e9d5ff"
          stroke="#4c1d95"
          strokeWidth={0.75}
        />
        {/* 외벽에 박힌 빛나는 보라 마법 결정 */}
        <circle cx={-18} cy={-26} r={10} fill={`url(#${crystalGlowId})`} />
        <path
          d="M-22 -27 L-18 -35 L-14 -26 L-18 -19 Z"
          fill="#c084fc"
          stroke="#f5d0fe"
          strokeWidth={0.8}
        />
        <circle cx={12} cy={-44} r={8} fill={`url(#${crystalGlowId})`} />
        <path
          d="M9 -44 L12 -50 L15 -43 L12 -38 Z"
          fill="#a855f7"
          stroke="#f5d0fe"
          strokeWidth={0.75}
        />
        {/* 주황-금빛 제뉴미스트 세로 휘장 */}
        <path
          d="M-15 -16 H-9 V-3 L-12 -6 L-15 -3 Z"
          fill="#ea580c"
          stroke="#fde047"
          strokeWidth={0.7}
        />
        <path d="M-3 0 V-14 Q2 -20 7 -14 V0 Z" fill="#1e1828" stroke="#a855f7" strokeWidth={0.8} />
      </g>

      {/* 오른쪽: 알카드노 협회 (거대한 원형 붉은 테두리 증기기관 보일러 + 대형 굴뚝 + 기계 풍차) */}
      <g transform="translate(22 0)">
        {/* 왼쪽 기계 풍차 날개 */}
        <g transform="translate(-14 -58)">
          <path
            d="M-14 -14 L14 14 M14 -14 L-14 14 M0 -18 V18 M-18 0 H18"
            stroke="#94a3b8"
            strokeWidth={1.6}
            strokeLinecap="round"
          />
          <circle cx={0} cy={0} r={3.5} fill="#475569" stroke="#cbd5e1" strokeWidth={0.8} />
        </g>

        {/* 뒤쪽 철제 배관과 대형 증기 굴뚝 */}
        <path
          d="M16 -24 H26 V-62 Q26 -70 18 -70"
          fill="none"
          stroke="#64748b"
          strokeWidth={5.5}
          strokeLinecap="round"
        />
        <path
          d="M16 -24 H26 V-62 Q26 -70 18 -70"
          fill="none"
          stroke="#94a3b8"
          strokeWidth={1.6}
          strokeLinecap="round"
        />
        {/* 대형 나팔형 기관차 굴뚝 */}
        <path
          d="M-5 -72 L-9 -96 H11 L7 -72 Z"
          fill="#475569"
          stroke="#1e293b"
          strokeWidth={0.95}
          strokeLinejoin="round"
        />
        <ellipse cx={1} cy={-96} rx={12} ry={5} fill="#64748b" stroke="#1e293b" strokeWidth={0.9} />
        <ellipse cx={1} cy={-97} rx={8} ry={2.8} fill="#94a3b8" />
        {/* 굴뚝 연금술 증기 */}
        <g fill="#d8b4fe" opacity={0.4}>
          <circle cx={6} cy={-105} r={4} />
          <circle cx={12} cy={-110} r={5} />
        </g>

        {/* 하단 석조 작업장 + 붉은 지붕 차양 */}
        <rect
          x={-18}
          y={-34}
          width={38}
          height={34}
          fill="#786b68"
          stroke="#2d2638"
          strokeWidth={0.95}
        />
        <path
          d="M-24 -30 L-16 -40 H20 L26 -30 Z"
          fill="#5c3636"
          stroke="#2d1a1a"
          strokeWidth={0.85}
        />
        <rect
          x={-12}
          y={-24}
          width={9}
          height={9}
          rx={1}
          fill="#fef08a"
          stroke="#451a03"
          strokeWidth={0.8}
        />
        <path d="M2 0 V-14 Q8 -19 14 -14 V0 Z" fill="#3a2a24" stroke="#1e1828" strokeWidth={0.85} />

        {/* 알카드노 상징: 거대한 원형 증기 보일러 전면 + 붉은 링 + 황금 증기종 */}
        <circle
          cx={1}
          cy={-56}
          r={19}
          fill={`url(#${boilerId})`}
          stroke="#1e293b"
          strokeWidth={1.1}
        />
        <circle cx={1} cy={-56} r={14.5} fill="none" stroke="#b91c1c" strokeWidth={3.4} />
        <circle cx={1} cy={-56} r={9.5} fill="#334155" stroke="#94a3b8" strokeWidth={1} />
        {/* 방사형 스포크 톱니 바퀴 */}
        <path
          d="M1 -69 V-43 M-12 -56 H14 M-8 -65 L10 -47 M10 -65 L-8 -47"
          stroke="#cbd5e1"
          strokeWidth={1.6}
          strokeLinecap="round"
        />
        <circle cx={1} cy={-56} r={4.2} fill="#dc2626" stroke="#facc15" strokeWidth={0.95} />
        {/* 왼쪽 황금 증기종 */}
        <path
          d="M-19 -68 Q-19 -76 -14 -76 Q-9 -76 -9 -68 Z"
          fill="#eab308"
          stroke="#713f12"
          strokeWidth={0.8}
        />
      </g>
    </g>
  )
}

/**
 * 시간의 신전 세 개의 문 회랑 (메이플스토리 270000000 대표 랜드마크 재현):
 * 나선 조각과 황금 띠를 두른 상아빛 대리석 기둥 회랑, 레이스 아치 장식,
 * 빨강(과거)·초록(현재)·주황(깨진 미래) 보석이 박힌 세 개의 문과 황금 화로
 */
export function TimeTemple({ scene }: { scene: Scene }): React.JSX.Element {
  const ids = useId().replace(/:/g, '')
  const pillarId = `pet-tt-pillar-${ids}`
  const probeHalf = Math.min(54, Math.round(scene.width * 0.16))
  const x = flattestX(scene, 0.58, 0.82, probeHalf)
  const ground = highestGround(scene, x - probeHalf, x + probeHalf) + 2
  const scale = fitScale(ground, 96, 1.04)
  const moundFoot = Math.max(
    6,
    (lowestGround(scene, x - probeHalf, x + probeHalf) + 6 - ground) / scale
  )
  const gold = '#d4a72c'
  const pillarXs = [-56, -34, -12, 10, 32, 54]

  return (
    <g transform={`translate(${x.toFixed(1)} ${ground.toFixed(1)}) scale(${scale.toFixed(3)})`}>
      <defs>
        <linearGradient id={pillarId} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="#fdfaf0" />
          <stop offset="55%" stopColor="#e8dfc5" />
          <stop offset="100%" stopColor="#bfb391" />
        </linearGradient>
      </defs>

      {/* 아래쪽 상아빛 신전 석조 기단 */}
      <path d={`M-64 ${moundFoot} Q-61 2 -58 -2 H58 Q61 2 64 ${moundFoot} Z`} fill="#c4baa2" />
      <rect
        x={-62}
        y={-6}
        width={124}
        height={6}
        fill="#e8dfc5"
        stroke="#a69a7c"
        strokeWidth={0.8}
      />

      {/* 상단 회랑 엔타블러처 (처마 지붕 + 황금 띠 + 중앙 에메랄드 보석) */}
      <path d="M-28 -74 Q0 -92 28 -74 Z" fill="#efe6cc" stroke="#a69a7c" strokeWidth={0.9} />
      <circle cx={0} cy={-81} r={3.2} fill="#34d399" stroke={gold} strokeWidth={0.9} />
      <rect
        x={-62}
        y={-74}
        width={124}
        height={13}
        fill="#efe6cc"
        stroke="#a69a7c"
        strokeWidth={0.9}
      />
      <path d="M-62 -71 H62 M-62 -63 H62" stroke={gold} strokeWidth={1.4} />

      {/* 기둥 사이 레이스 아치 (5칸) */}
      {pillarXs.slice(0, -1).map((px, idx) => {
        const cx = px + 11
        return (
          <g key={idx}>
            <path
              d={`M${px + 4} -6 V-48 Q${cx} -61 ${px + 18} -48 V-6 Z`}
              fill={idx >= 1 && idx <= 3 ? '#f3ece0' : '#ccfbf1'}
              fillOpacity={idx >= 1 && idx <= 3 ? 0.92 : 0.36}
              stroke="#c9bc99"
              strokeWidth={0.85}
            />
            {/* 아치 위 상아색 레이스 스크롤워크 로제트 */}
            <circle cx={cx} cy={-56.5} r={3} fill="none" stroke="#ffffff" strokeWidth={1.1} />
            <path
              d={`M${px + 5} -52 Q${cx - 4} -58 ${cx - 1} -53 M${px + 17} -52 Q${cx + 4} -58 ${cx + 1} -53`}
              fill="none"
              stroke="#ffffff"
              strokeWidth={1}
            />
          </g>
        )
      })}

      {/* 중앙 3칸: 메이플 270000000 세 개의 문 (빨강·초록·주황 보석 + 열린 문 & 깨진 문) */}
      {(
        [
          { cx: -23, gem: '#dc2626', state: 'open' },
          { cx: -1, gem: '#16a34a', state: 'open' },
          { cx: 21, gem: '#ea580c', state: 'cracked' }
        ] as const
      ).map(({ cx, gem, state }) => (
        <g key={cx}>
          {/* 문틀 아치 */}
          <path
            d={`M${cx - 7.5} -6 V-42 Q${cx} -51 ${cx + 7.5} -42 V-6 Z`}
            fill="#d9d1b6"
            stroke="#948869"
            strokeWidth={0.8}
          />
          {state === 'open' ? (
            <>
              {/* 양옆으로 살짝 열린 문짝 + 어두운 통로 */}
              <path d={`M${cx - 6} -6 V-41 Q${cx} -48 ${cx + 6} -41 V-6 Z`} fill="#272226" />
              <path
                d={`M${cx - 6} -6 V-40 L${cx - 2.2} -39 V-6 Z`}
                fill="#c2c5a8"
                stroke={gold}
                strokeWidth={0.6}
              />
              <path
                d={`M${cx + 6} -6 V-40 L${cx + 2.2} -39 V-6 Z`}
                fill="#c2c5a8"
                stroke={gold}
                strokeWidth={0.6}
              />
            </>
          ) : (
            <>
              {/* 오른쪽 미래의 문: 닫힌 황금 문양 문 + 아래쪽 어둡게 깨진 틈 */}
              <path
                d={`M${cx - 6} -6 V-41 Q${cx} -48 ${cx + 6} -41 V-6 Z`}
                fill="#c7c9a6"
                stroke={gold}
                strokeWidth={0.7}
              />
              <path
                d={`M${cx} -45 V-6 M${cx - 4} -32 Q${cx} -37 ${cx + 4} -32`}
                stroke={gold}
                strokeWidth={0.75}
                fill="none"
              />
              <path
                d={`M${cx - 4.5} -6 L${cx - 2} -17 L${cx + 0.5} -22 L${cx + 3} -15 L${cx + 5} -6 Z`}
                fill="#2b1e2c"
              />
            </>
          )}
          {/* 아치 꼭대기 보석 (빨강 / 초록 / 주황) */}
          <circle cx={cx} cy={-51.5} r={3.1} fill={gem} stroke={gold} strokeWidth={0.95} />
          <circle cx={cx - 0.9} cy={-52.5} r={0.9} fill="#ffffff" opacity={0.8} />
        </g>
      ))}

      {/* 양끝 칸 황금 시간의 등불 화로 */}
      {[-45, 43].map((bx) => (
        <g key={bx} transform={`translate(${bx} -6)`}>
          <path d="M-5.5 0 L-4 -9 H4 L5.5 0 Z" fill="#bfb28e" stroke="#7d7254" strokeWidth={0.75} />
          <rect x={-4.5} y={-12} width={9} height={3} rx={0.8} fill={gold} />
          <circle cx={0} cy={-16} r={3.6} fill="#fffbeb" stroke={gold} strokeWidth={0.8} />
          <path d="M-3 -19.5 H3" stroke="#92400e" strokeWidth={1.2} />
        </g>
      ))}

      {/* 6개의 나선 무늬 + 황금 띠 대리석 기둥 */}
      {pillarXs.map((px) => (
        <g key={px}>
          <rect
            x={px - 4}
            y={-61}
            width={8}
            height={55}
            fill={`url(#${pillarId})`}
            stroke="#9c9072"
            strokeWidth={0.75}
          />
          {/* 기둥 나선 홈 */}
          <path
            d={`M${px - 3.5} -52 L${px + 3.5} -47 M${px - 3.5} -40 L${px + 3.5} -35 M${px - 3.5} -28 L${px + 3.5} -23 M${px - 3.5} -16 L${px + 3.5} -11`}
            stroke="#c4b898"
            strokeWidth={0.85}
          />
          <rect x={px - 5.2} y={-62} width={10.4} height={3.5} rx={0.6} fill={gold} />
          <rect x={px - 4.4} y={-35} width={8.8} height={2.4} fill={gold} />
          <rect x={px - 5.2} y={-9.5} width={10.4} height={3.5} rx={0.6} fill={gold} />
        </g>
      ))}
    </g>
  )
}
