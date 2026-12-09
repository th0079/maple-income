import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { TownDefinition } from '@shared/attendance'
import { PetArt } from './petArt'
import { getPetBehavior } from './petBehaviors'
import { TownSky, TownTerrain } from './petTowns'
import { buildTerrain, type Terrain } from './petTerrain'
import type { PointRise } from './usePointRise'
import {
  cheerPet,
  cheerSwimmer,
  grabPet,
  releasePet,
  releaseSwimmer,
  settlePet,
  spawnPet,
  stepPet,
  stepSwim,
  toLand,
  toSwimming,
  type PetState
} from './petPhysics'

/** 펫이 걷지 않고 유영하는 물속 마을 */
const WATER_TOWNS: ReadonlySet<string> = new Set(['aquarium'])

interface PetHabitatProps {
  /** 수익 추세 값 (2개 미만이면 기본 언덕) */
  values: number[]
  /** 지면으로 그릴 마을. null이면(마을 끔) 원래 흰색 추세 그래프를 지면으로 그린다 */
  town: TownDefinition | null
  /** 뛰어다닐 펫. null이면(펫 끔) 지면만 그린다 */
  petId: string | null
  /** 환산 포인트가 오르면 바뀐다 — 펫이 기뻐서 뛰고 오른 양을 말풍선으로 띄운다 */
  cheer?: PointRise | null
}

/** 기뻐서 도는 모션 길이 (index.css pet-cheer와 같게) */
const CHEER_SPIN_MS = 700
/** 오른 양 말풍선을 띄워 두는 시간 (index.css pet-cheer-bubble과 같게) */
const CHEER_BUBBLE_MS = 1600

/** 던지는 속도를 잴 때 쓰는 최근 움직임 구간 (ms) */
const THROW_SAMPLE_MS = 80

function renderPet(element: HTMLElement, state: PetState): void {
  element.style.transform = `translate3d(${state.x.toFixed(1)}px, ${state.y.toFixed(1)}px, 0)`
  if (element.dataset.petMode !== state.mode) element.dataset.petMode = state.mode
  const facing = String(state.facing)
  if (element.dataset.petFacing !== facing) element.dataset.petFacing = facing
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), Math.max(min, max))
}

/**
 * 카드 하나를 펫의 집으로 쓴다. 수익 추세 그래프를 고른 메이플월드 마을 지형(마을을 끄면 원래 흰색 그래프)으로 그려
 * 지면으로 삼고, 펫을 켜 두었으면 펫이 그 위를 뛰어다닌다(PetActor).
 * 부모 카드는 position: relative + overflow: hidden이어야 하고, 카드 내용은 z-10으로 지형(z-0)과 펫(z-20) 사이에 둔다.
 * 카드 크기는 ResizeObserver로 다시 재어 지형을 다시 그린다
 */
export default function PetHabitat({
  values,
  town,
  petId,
  cheer = null
}: PetHabitatProps): React.JSX.Element {
  const terrainLayerRef = useRef<HTMLDivElement>(null)
  const [size, setSize] = useState<{ width: number; height: number } | null>(null)

  // 값 배열이 렌더마다 새로 만들어져도 내용이 같으면 지형을 다시 만들지 않는다
  const valuesKey = values.join(',')
  const terrain = useMemo(() => {
    if (!size) return null
    const source = valuesKey ? valuesKey.split(',').map(Number) : []
    return buildTerrain(source, size.width, size.height)
  }, [valuesKey, size])

  useLayoutEffect(() => {
    const layer = terrainLayerRef.current
    if (!layer) return
    const updateSize = (rawWidth: number, rawHeight: number): void => {
      const width = Math.round(rawWidth)
      const height = Math.round(rawHeight)
      // 창을 빠르게 줄였다 늘리는 중 일시적으로 0이 들어와도 직전 지형을 유지해 빈 화면 번쩍임을 막는다
      if (width <= 0 || height <= 0) return
      setSize((prev) =>
        prev && prev.width === width && prev.height === height ? prev : { width, height }
      )
    }
    const rect = layer.getBoundingClientRect()
    updateSize(rect.width, rect.height)
    const observer = new ResizeObserver(([entry]) => {
      updateSize(entry.contentRect.width, entry.contentRect.height)
    })
    observer.observe(layer)
    return () => observer.disconnect()
  }, [])

  return (
    <>
      {/* 지형 (카드 내용 아래) */}
      <div
        ref={terrainLayerRef}
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-0"
        data-pet-town={town?.id ?? 'plain'}
      >
        <TownSky town={town} />
        {terrain && <TownTerrain town={town} terrain={terrain} />}
      </div>
      {petId && (
        <PetActor
          terrain={terrain}
          petId={petId}
          cheer={cheer}
          swimming={!!town && WATER_TOWNS.has(town.id)}
        />
      )}
    </>
  )
}

/**
 * 지면 위를 뛰어다니는 펫 (카드 내용 위 레이어).
 * - 레이어는 pointer-events: none이라 카드 클릭을 막지 않고, 펫만 마우스로 잡는다(카드 밖으로는 못 끌고 간다)
 * - 위치는 매 프레임 transform: translate3d로만 바꾸고(리플로우 없음), 상태·방향은 data 속성으로 CSS 애니메이션을 고른다
 * - 창이 가려졌거나(document.hidden) 다른 창에 포커스가 가 있으면 멈추고, 동작 줄이기 설정이면 움직이지 않는다
 * - 물속 마을(swimming)이면 걷지 않고 유영한다 (발차기·물의 저항, 잡았다 놓으면 미끄러지고 기뻐하면 솟구친다)
 */
function PetActor({
  terrain,
  petId,
  cheer,
  swimming
}: {
  terrain: Terrain | null
  petId: string
  cheer: PointRise | null
  swimming: boolean
}): React.JSX.Element {
  const behavior = getPetBehavior(petId)
  /** 물속 마을이거나 공중 비행·부유형 펫이면 유영 물리를 쓴다 */
  const floating = swimming || behavior.locomotion === 'air'
  const petRef = useRef<HTMLDivElement>(null)
  const stateRef = useRef<PetState | null>(null)
  const terrainRef = useRef<Terrain | null>(null)
  /** 기뻐서 뛰게 한다 (루프 effect가 채운다 — 루프가 멈춰 있으면 바로 내려놓는다) */
  const jumpForJoyRef = useRef<(() => void) | null>(null)
  const [bubble, setBubble] = useState<{ id: number; text: string } | null>(null)
  /** 펫이 나타날 때 이미 지나간 오름에는 반응하지 않는다 */
  const seenCheerIdRef = useRef(cheer?.id ?? 0)
  /** 유영/공중 부유 여부 및 펫 고유 움직임 프로필 (루프·마우스 처리가 최신 값을 읽는다) */
  const floatingRef = useRef(floating)
  const behaviorRef = useRef(behavior)

  // 환산 포인트가 오르면: 제자리에서 높이 뛰며 한 바퀴 돌고, 오른 양을 말풍선으로 띄운다
  useEffect(() => {
    const pet = petRef.current
    if (!cheer || !pet || cheer.id === seenCheerIdRef.current) return
    seenCheerIdRef.current = cheer.id
    jumpForJoyRef.current?.()
    // 연달아 오르면 도는 모션을 처음부터 다시 튼다
    delete pet.dataset.petCheer
    void pet.offsetWidth
    pet.dataset.petCheer = ''
    setBubble({ id: cheer.id, text: `+${cheer.amount.toLocaleString()}P` })
    const spinTimer = window.setTimeout(() => delete pet.dataset.petCheer, CHEER_SPIN_MS)
    const bubbleTimer = window.setTimeout(() => setBubble(null), CHEER_BUBBLE_MS)
    return () => {
      window.clearTimeout(spinTimer)
      window.clearTimeout(bubbleTimer)
    }
  }, [cheer])

  // 지형·마을·펫이 바뀌면 처음이면 세우고, 이미 있으면 새 지면·비행 여부에 맞춘다.
  // 물속 마을이거나 비행/부유형 펫이면 그 자리에서 유영을 시작하고, 육지 지상형 펫이면 지면으로 떨어진다
  useEffect(() => {
    terrainRef.current = terrain
    floatingRef.current = floating
    behaviorRef.current = behavior
    const pet = petRef.current
    if (!terrain || !pet) return
    const floors = [terrain.floor]
    const current = stateRef.current ?? spawnPet(floors, behavior.config)
    let next = floating ? toSwimming(current) : toLand(current)
    next = floating
      ? stepSwim(next, 0, floors, terrain.area, behavior.config, behavior.swim)
      : stateRef.current
        ? stepPet(next, 0, floors, terrain.area, behavior.config)
        : next
    // 동작 줄이기면 루프가 돌지 않으므로, 지상 펫으로 바뀌면 바로 지면에 내려놓는다 (평소에는 떨어지는 모습을 보인다)
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (!floating && next.mode === 'fall' && reducedMotion) {
      next = settlePet(next, floors, terrain.area, behavior.config)
    }
    stateRef.current = next
    renderPet(pet, stateRef.current)
  }, [terrain, floating, behavior])

  useEffect(() => {
    const pet = petRef.current
    if (!pet) return
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)')
    let frame = 0
    let lastTime = 0
    /** 잡고 있는 동안: 펫 왼쪽 위와 마우스의 거리, 던지는 속도를 잴 최근 위치 */
    let drag: {
      pointerId: number
      offsetX: number
      offsetY: number
      samples: { time: number; x: number; y: number }[]
    } | null = null

    const tick = (time: number): void => {
      frame = 0
      const terrainNow = terrainRef.current
      if (stateRef.current && terrainNow) {
        const elapsed = lastTime ? (time - lastTime) / 1000 : 0
        const currentBehavior = behaviorRef.current
        stateRef.current = floatingRef.current
          ? stepSwim(
              stateRef.current,
              elapsed,
              [terrainNow.floor],
              terrainNow.area,
              currentBehavior.config,
              currentBehavior.swim
            )
          : stepPet(
              stateRef.current,
              elapsed,
              [terrainNow.floor],
              terrainNow.area,
              currentBehavior.config
            )
        renderPet(pet, stateRef.current)
      }
      lastTime = time
      frame = requestAnimationFrame(tick)
    }

    const shouldRun = (): boolean =>
      !document.hidden && document.hasFocus() && !reducedMotion.matches
    const syncLoop = (): void => {
      if (shouldRun()) {
        if (!frame) {
          lastTime = 0
          frame = requestAnimationFrame(tick)
        }
      } else if (frame) {
        cancelAnimationFrame(frame)
        frame = 0
      }
    }

    const toLayer = (event: PointerEvent): { x: number; y: number } => {
      const base = (pet.offsetParent ?? pet).getBoundingClientRect()
      return { x: event.clientX - base.left, y: event.clientY - base.top }
    }
    /** 카드 안으로만 옮긴다 */
    const keepInside = (x: number, y: number): { x: number; y: number } => {
      const area = terrainRef.current?.area
      if (!area) return { x, y }
      const { width, height } = behaviorRef.current.config
      return {
        x: clamp(x, 0, area.width - width),
        y: clamp(y, 0, area.bottom - height)
      }
    }

    jumpForJoyRef.current = () => {
      const state = stateRef.current
      const terrainNow = terrainRef.current
      if (!state) return
      const currentBehavior = behaviorRef.current
      if (floatingRef.current) {
        const next = cheerSwimmer(state, currentBehavior.swim)
        if (next === state) return
        stateRef.current = next
        renderPet(pet, next)
        return
      }
      let next = cheerPet(state, currentBehavior.config)
      if (next === state) return
      if (!frame && terrainNow) {
        next = settlePet(next, [terrainNow.floor], terrainNow.area, currentBehavior.config)
      }
      stateRef.current = next
      renderPet(pet, next)
    }

    const release = (throwVx: number, throwVy: number): void => {
      const state = stateRef.current
      const terrainNow = terrainRef.current
      drag = null
      if (!state) return
      const currentBehavior = behaviorRef.current
      if (floatingRef.current) {
        // 물속·공중 부유에서는 던진 쪽으로 미끄러지다 다시 유영/비행한다 (멈춰 있어도 그 자리에 떠 있다)
        stateRef.current = releaseSwimmer(state, throwVx, throwVy, currentBehavior.swim)
        renderPet(pet, stateRef.current)
        return
      }
      let next = releasePet(state, throwVx, throwVy, currentBehavior.config)
      // 루프가 멈춰 있으면(동작 줄이기 등) 바로 지면까지 내려놓는다
      if (!frame && terrainNow) {
        next = settlePet(next, [terrainNow.floor], terrainNow.area, currentBehavior.config)
      }
      stateRef.current = next
      renderPet(pet, next)
    }

    const onPointerDown = (event: PointerEvent): void => {
      const state = stateRef.current
      if (!state || event.button !== 0) return
      event.preventDefault()
      pet.setPointerCapture(event.pointerId)
      const point = toLayer(event)
      drag = {
        pointerId: event.pointerId,
        offsetX: point.x - state.x,
        offsetY: point.y - state.y,
        samples: [{ time: event.timeStamp, ...point }]
      }
      stateRef.current = grabPet(state)
      renderPet(pet, stateRef.current)
    }

    const onPointerMove = (event: PointerEvent): void => {
      const state = stateRef.current
      if (!drag || !state || event.pointerId !== drag.pointerId) return
      // 버튼을 뗀 것을 놓쳤으면(창 밖에서 뗌 등) 그 자리에서 놓는다
      if (event.buttons === 0) {
        release(0, 0)
        return
      }
      const point = toLayer(event)
      drag.samples = [...drag.samples, { time: event.timeStamp, ...point }].filter(
        (sample) => sample.time >= event.timeStamp - THROW_SAMPLE_MS
      )
      stateRef.current = {
        ...state,
        ...keepInside(point.x - drag.offsetX, point.y - drag.offsetY)
      }
      renderPet(pet, stateRef.current)
    }

    /** 버튼을 떼면 최근 움직임으로 던지고, 취소되거나 잡기가 풀리면 그 자리에서 놓는다 */
    const onPointerUp = (event: PointerEvent): void => {
      if (!drag || !stateRef.current || event.pointerId !== drag.pointerId) return
      // 놓는 순간 기준 최근 움직임만 본다 (멈춰 있다가 놓으면 던지지 않고 그 자리에서 떨어진다)
      const recent = [...drag.samples, { time: event.timeStamp, ...toLayer(event) }].filter(
        (sample) => sample.time >= event.timeStamp - THROW_SAMPLE_MS
      )
      const first = recent[0]
      const last = recent[recent.length - 1]
      const seconds = (last.time - first.time) / 1000
      const thrown = event.type === 'pointerup' && seconds > 0
      release(thrown ? (last.x - first.x) / seconds : 0, thrown ? (last.y - first.y) / seconds : 0)
    }

    pet.addEventListener('pointerdown', onPointerDown)
    pet.addEventListener('pointermove', onPointerMove)
    pet.addEventListener('pointerup', onPointerUp)
    pet.addEventListener('pointercancel', onPointerUp)
    pet.addEventListener('lostpointercapture', onPointerUp)
    syncLoop()
    document.addEventListener('visibilitychange', syncLoop)
    window.addEventListener('focus', syncLoop)
    window.addEventListener('blur', syncLoop)
    reducedMotion.addEventListener('change', syncLoop)

    return () => {
      jumpForJoyRef.current = null
      if (frame) cancelAnimationFrame(frame)
      pet.removeEventListener('pointerdown', onPointerDown)
      pet.removeEventListener('pointermove', onPointerMove)
      pet.removeEventListener('pointerup', onPointerUp)
      pet.removeEventListener('pointercancel', onPointerUp)
      pet.removeEventListener('lostpointercapture', onPointerUp)
      document.removeEventListener('visibilitychange', syncLoop)
      window.removeEventListener('focus', syncLoop)
      window.removeEventListener('blur', syncLoop)
      reducedMotion.removeEventListener('change', syncLoop)
    }
  }, [])

  return (
    // 펫 (카드 내용 위). 레이어는 클릭을 통과시키고 펫만 잡는다
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 z-20">
      <div
        ref={petRef}
        className="pet-sprite"
        data-pet-motion={behavior.motion}
        style={
          {
            '--pet-idle-ms': `${behavior.idleMs}ms`,
            '--pet-move-ms': `${behavior.moveMs}ms`
          } as React.CSSProperties
        }
        title="잡아서 옮길 수 있어요"
      >
        <div className="pet-flip">
          <div className="pet-motion">
            <PetArt petId={petId} className="block h-full w-full drop-shadow-sm" />
          </div>
        </div>
        {bubble && (
          <span key={bubble.id} className="pet-cheer-bubble">
            {bubble.text}
          </span>
        )}
      </div>
    </div>
  )
}
