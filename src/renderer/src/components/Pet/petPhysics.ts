/**
 * 대시보드 펫의 2D 물리와 상태 머신 (DOM과 무관한 순수 함수 — PetHabitat이 매 프레임 부른다).
 * 좌표는 펫 영역(카드) 왼쪽 위 기준 px, y는 아래로 갈수록 커진다. 펫 위치(x, y)는 펫 상자의 왼쪽 위.
 * 바닥은 평평한 발판(top) 또는 굴곡진 지면(surface — 수익 추세 그래프)이다.
 *
 * 상태:
 * - idle: 바닥에서 잠시 멈춰 둘러본다
 * - walk: 바닥(지면 굴곡)을 따라 좌우로 걷고 가끔 제자리에서 통 뛴다. 끝에 닿으면 다른 발판으로 점프하거나
 *   갈 곳이 없으면 돌아선다
 * - jump: 포물선 점프 (목표 바닥에만 내린다)
 * - fall: 바닥 없이 떨어지는 중. 영역 위·좌우 끝에서 튕기고, 아래로 한참 벗어나면 첫 바닥으로 다시 떨어뜨린다
 * - drag: 마우스로 잡고 있는 중 (물리를 멈추고 놓으면 fall로 던진다)
 * - swim: 물속 마을(아쿠아리움)에서 유영한다 — 중력 없이 발차기로 나아가고 물의 저항으로 미끄러지듯 느려진다
 *   (stepSwim이 진행한다. 아래 '유영' 부분)
 */

export type PetMode = 'idle' | 'walk' | 'jump' | 'fall' | 'drag' | 'swim'

/** 펫이 다니는 영역 (카드 크기). 위·좌우 끝에서 튕기고, bottom보다 한참 아래로 떨어지면 다시 나온다 */
export interface PetArea {
  width: number
  bottom: number
}

/** 펫이 걷는 바닥. top은 발이 닿는 높이(평평한 발판), surface가 있으면 x(펫 가운데)마다 발이 닿는 높이(지면) */
export interface Platform {
  left: number
  right: number
  top: number
  surface?: (x: number) => number
}

/** x(펫 가운데)에서 발이 닿는 높이 */
export function groundAt(platform: Platform, x: number): number {
  return platform.surface ? platform.surface(x) : platform.top
}

export interface PetState {
  x: number
  y: number
  vx: number
  vy: number
  mode: PetMode
  /** 1 = 오른쪽, -1 = 왼쪽 */
  facing: 1 | -1
  /** 서 있는 발판 번호 (공중이면 -1) */
  platform: number
  /** 점프해서 내릴 발판 번호 (점프 중이 아니면 -1). 점프 중에는 이 발판에만 내린다 */
  target: number
  /** 지금 상태(idle·walk)가 끝날 때까지 남은 초 */
  timer: number
}

export interface PetConfig {
  width: number
  height: number
  /** 중력 (px/s²) */
  gravity: number
  /** 걷는 속도 (px/s) */
  walkSpeed: number
  idleSeconds: [number, number]
  walkSeconds: [number, number]
  /** 끝에 닿았을 때 갈 수 있는 카드가 있으면 점프할 확률 */
  jumpChance: number
  /** 갈 카드가 없을 때 그냥 떨어져 버릴 확률 (떨어지면 첫 카드로 다시 나온다) */
  dropOffChance: number
  /** 옆 카드까지 건너뛸 수 있는 최대 수평 거리 */
  maxJumpGap: number
  /** 위쪽 카드로 오를 수 있는 최대 높이 */
  maxJumpRise: number
  /** 착지 지점을 카드 가장자리에서 안쪽으로 들이는 거리 */
  landingInset: number
  /** 한 프레임 최대 시간 (창이 멈췄다 돌아와도 순간이동하지 않게) */
  maxStep: number
  /** 걷는 동안 1초에 제자리 통 뛰기를 할 확률 */
  hopRate: number
  /** 제자리 통 뛰기 높이 (px) */
  hopHeight: number
  /** 마우스로 던질 때 최대 속도 (px/s) */
  maxThrowSpeed: number
  /** 기뻐서 제자리 점프할 때 높이 (px) */
  cheerHeight: number
}

export const DEFAULT_PET_CONFIG: PetConfig = {
  width: 36,
  height: 36,
  gravity: 1800,
  walkSpeed: 42,
  idleSeconds: [1.2, 3.5],
  walkSeconds: [2, 5],
  jumpChance: 0.8,
  // 카드 안을 다니므로 끝에서 걸어 떨어지지는 않는다 (마우스로 밖에 놓으면 떨어진다)
  dropOffChance: 0,
  maxJumpGap: 160,
  maxJumpRise: 80,
  landingInset: 20,
  maxStep: 1 / 20,
  hopRate: 0.12,
  hopHeight: 26,
  maxThrowSpeed: 900,
  cheerHeight: 44
}

type Random = () => number

function between([min, max]: [number, number], random: Random): number {
  return min + (max - min) * random()
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), Math.max(min, max))
}

/** 첫 번째 바닥에서 나오는 자리 (긴 바닥이어도 왼쪽에서 최대 80px 안쪽) */
function spawnX(floor: Platform, config: PetConfig): number {
  return floor.left + Math.min(80, (floor.right - floor.left - config.width) / 2)
}

/** 첫 번째 바닥에 서 있는 상태 */
export function spawnPet(
  platforms: Platform[],
  config: PetConfig = DEFAULT_PET_CONFIG,
  random: Random = Math.random
): PetState {
  const first = platforms[0]
  const x = first ? spawnX(first, config) : 0
  const y = first ? groundAt(first, x + config.width / 2) - config.height : 0
  return {
    x,
    y,
    vx: 0,
    vy: 0,
    mode: first ? 'idle' : 'fall',
    facing: random() < 0.5 ? 1 : -1,
    platform: first ? 0 : -1,
    target: -1,
    timer: between(config.idleSeconds, random)
  }
}

/** 첫 번째 바닥보다 조금 높은 곳에서 떨어뜨린다 (영역 밖으로 떨어졌을 때) */
export function respawnPet(
  platforms: Platform[],
  config: PetConfig = DEFAULT_PET_CONFIG
): PetState {
  const first = platforms[0]
  const x = first ? spawnX(first, config) : 0
  return {
    x,
    y: first ? Math.max(0, groundAt(first, x + config.width / 2) - config.height - 60) : 0,
    vx: 0,
    vy: 0,
    mode: 'fall',
    facing: 1,
    platform: -1,
    target: -1,
    timer: 0
  }
}

/**
 * 지금 발판 끝에서 facing 쪽으로 점프할 카드. 옆 카드(가까운 순)를 먼저, 없으면 아래 카드.
 * 돌려주는 값은 착지할 펫 위치까지 포함한다
 */
export function findJumpTarget(
  platforms: Platform[],
  current: number,
  facing: 1 | -1,
  x: number,
  config: PetConfig = DEFAULT_PET_CONFIG
): { platform: number; x: number; y: number } | null {
  const from = platforms[current]
  if (!from) return null
  let best: { platform: number; x: number; y: number; cost: number } | null = null
  platforms.forEach((target, index) => {
    if (index === current) return
    const rise = from.top - target.top
    if (rise > config.maxJumpRise) return
    const width = target.right - target.left
    if (width < config.width + config.landingInset * 2) return
    const sideGap = facing > 0 ? target.left - from.right : from.left - target.right
    let landingX: number
    if (sideGap >= -1) {
      // 옆 카드: 가까운 가장자리 안쪽에 내린다
      if (sideGap > config.maxJumpGap) return
      landingX =
        facing > 0
          ? target.left + config.landingInset
          : target.right - config.width - config.landingInset
    } else if (target.top > from.top + 4) {
      // 아래 카드 (한 줄로 쌓인 좁은 화면): 지금 자리에서 조금 앞쪽에 내린다
      landingX = clamp(
        x + facing * 30,
        target.left + config.landingInset,
        target.right - config.width - config.landingInset
      )
    } else {
      return
    }
    const landingY = target.top - config.height
    const cost = Math.abs(landingX - x) + Math.abs(landingY - (from.top - config.height)) * 0.5
    if (!best || cost < best.cost) best = { platform: index, x: landingX, y: landingY, cost }
  })
  if (!best) return null
  const { platform, x: tx, y: ty } = best
  return { platform, x: tx, y: ty }
}

/** (x, y)에서 (tx, ty)에 닿는 포물선 초기 속도. 비행 시간은 거리에 맞춰 0.32~0.7초 */
export function jumpVelocity(
  x: number,
  y: number,
  tx: number,
  ty: number,
  gravity: number
): { vx: number; vy: number } {
  const dx = tx - x
  const dy = ty - y
  const time = clamp(0.32 + Math.hypot(dx, dy) / 700, 0.32, 0.7)
  return { vx: dx / time, vy: (dy - 0.5 * gravity * time * time) / time }
}

function landOn(
  state: PetState,
  platforms: Platform[],
  index: number,
  config: PetConfig,
  random: Random
): PetState {
  const target = platforms[index]
  const x = clamp(state.x, target.left, target.right - config.width)
  return {
    ...state,
    x,
    y: groundAt(target, x + config.width / 2) - config.height,
    vx: 0,
    vy: 0,
    mode: 'idle',
    platform: index,
    target: -1,
    timer: between([0.4, 1.2], random)
  }
}

/** 한 프레임 진행 */
export function stepPet(
  state: PetState,
  elapsedSeconds: number,
  platforms: Platform[],
  area: PetArea,
  config: PetConfig = DEFAULT_PET_CONFIG,
  random: Random = Math.random
): PetState {
  const dt = clamp(elapsedSeconds, 0, config.maxStep)
  if (platforms.length === 0 || state.mode === 'drag') return state

  if (state.mode === 'idle' || state.mode === 'walk') {
    const ground = platforms[state.platform]
    // 카드가 사라졌거나 펫이 카드 밖에 있으면(창 크기가 바뀜) 떨어뜨린다
    const centerX = state.x + config.width / 2
    if (!ground || centerX < ground.left || centerX > ground.right) {
      return { ...state, mode: 'fall', platform: -1, vx: 0, vy: 0 }
    }
    // 카드 크기가 바뀌어도 바닥에 붙어 있게 한다 (지면이면 굴곡을 따라 높이가 바뀐다)
    const feetAt = (x: number): number => groundAt(ground, x + config.width / 2) - config.height
    const grounded = { ...state, y: feetAt(state.x) }
    const minX = ground.left
    const maxX = ground.right - config.width

    if (grounded.mode === 'idle') {
      const timer = grounded.timer - dt
      if (timer > 0) return { ...grounded, timer }
      const facing: 1 | -1 = random() < 0.5 ? 1 : -1
      return { ...grounded, mode: 'walk', facing, timer: between(config.walkSeconds, random) }
    }

    const x = grounded.x + grounded.facing * config.walkSpeed * dt
    const timer = grounded.timer - dt
    const atEdge = grounded.facing > 0 ? x >= maxX : x <= minX
    if (!atEdge) {
      // 가끔 제자리에서 통 뛴다 (같은 바닥에 다시 내린다 — 끝에 가까우면 뛰지 않는다)
      const roomAhead = grounded.facing > 0 ? maxX - x : x - minX
      if (roomAhead > 48 && random() < config.hopRate * dt) {
        return {
          ...grounded,
          x,
          y: feetAt(x),
          vx: grounded.facing * config.walkSpeed * 1.6,
          vy: -Math.sqrt(2 * config.gravity * config.hopHeight),
          mode: 'jump',
          platform: -1,
          target: grounded.platform,
          timer: 0
        }
      }
      if (timer > 0) return { ...grounded, x, y: feetAt(x), timer }
      return {
        ...grounded,
        x,
        y: feetAt(x),
        mode: 'idle',
        timer: between(config.idleSeconds, random)
      }
    }

    const edgeX = clamp(x, minX, maxX)
    const target = findJumpTarget(platforms, grounded.platform, grounded.facing, edgeX, config)
    if (target && random() < config.jumpChance) {
      const { vx, vy } = jumpVelocity(edgeX, feetAt(edgeX), target.x, target.y, config.gravity)
      return {
        ...grounded,
        x: edgeX,
        y: feetAt(edgeX),
        vx,
        vy,
        mode: 'jump',
        platform: -1,
        target: target.platform,
        timer: 0
      }
    }
    if (!target && random() < config.dropOffChance) {
      // 갈 곳이 없어 끝에서 걸어 내려간다 (몸 가운데가 카드 밖이라 같은 카드에 다시 내리지 않는다.
      // 화면 밖으로 나가면 첫 카드로 다시 나온다)
      return {
        ...grounded,
        x:
          grounded.facing > 0
            ? ground.right - config.width / 2 + 1
            : ground.left - config.width / 2 - 1,
        vx: grounded.facing * config.walkSpeed,
        vy: 0,
        mode: 'fall',
        platform: -1,
        target: -1,
        timer: 0
      }
    }
    // 돌아서서 잠깐 쉰다
    return {
      ...grounded,
      x: edgeX,
      y: feetAt(edgeX),
      facing: grounded.facing > 0 ? -1 : 1,
      mode: 'idle',
      timer: between([0.5, 1.5], random)
    }
  }

  // 공중 (jump · fall). 던져서 영역 위·좌우 끝에 닿으면 힘을 잃고 튕긴다
  let vy = state.vy + config.gravity * dt
  let vx = state.vx
  let x = state.x + vx * dt
  const maxX = area.width - config.width
  if (maxX > 0 && x < 0) {
    x = 0
    vx = Math.abs(vx) * 0.5
  } else if (maxX > 0 && x > maxX) {
    x = maxX
    vx = -Math.abs(vx) * 0.5
  }
  let y = state.y + vy * dt
  if (y < 0) {
    y = 0
    vy = Math.abs(vy) * 0.3
  }
  const jumpTarget = state.mode === 'jump' ? platforms[state.target] : undefined
  if (vy > 0) {
    const prevFeet = state.y + config.height
    const nextFeet = y + config.height
    const centerX = x + config.width / 2
    // 점프는 목표 카드에만 내린다 (아래 카드로 뛸 때 출발한 카드에 다시 걸리지 않게). 떨어질 때는 아무 카드나
    const candidates = jumpTarget ? [state.target] : platforms.map((_, index) => index)
    const prevCenterX = state.x + config.width / 2
    for (const index of candidates) {
      const platform = platforms[index]
      if (centerX < platform.left || centerX > platform.right) continue
      // 발판은 위에서 내려와 윗면을 지날 때 내린다. 지면은 발이 지면 아래에 있기만 해도 내린다(지면 속에 놓아도 올라선다)
      const crossed = platform.surface
        ? nextFeet >= platform.surface(centerX)
        : prevFeet <= groundAt(platform, prevCenterX) + 0.5 && nextFeet >= platform.top
      if (crossed) return landOn({ ...state, x, y }, platforms, index, config, random)
    }
    // 목표 카드를 지나쳤으면(점프 중 창 크기가 바뀜) 그냥 떨어진다
    if (state.mode === 'jump' && (!jumpTarget || nextFeet > groundAt(jumpTarget, centerX) + 40)) {
      return { ...state, x, y, vx, vy, mode: 'fall', target: -1 }
    }
  }
  if (y > area.bottom + 200) return respawnPet(platforms, config)
  const facing: 1 | -1 = vx > 0 ? 1 : vx < 0 ? -1 : state.facing
  return { ...state, x, y, vx, vy, facing }
}

/** 기뻐서 제자리에서 높이 뛴다 (바닥에 서 있을 때만 — 공중·잡혀 있으면 그대로). 같은 바닥에 다시 내린다 */
export function cheerPet(state: PetState, config: PetConfig = DEFAULT_PET_CONFIG): PetState {
  if ((state.mode !== 'idle' && state.mode !== 'walk') || state.platform < 0) return state
  return {
    ...state,
    vx: 0,
    vy: -Math.sqrt(2 * config.gravity * config.cheerHeight),
    mode: 'jump',
    platform: -1,
    target: state.platform,
    timer: 0
  }
}

/** 마우스로 잡는다 (물리를 멈춘다) */
export function grabPet(state: PetState): PetState {
  return { ...state, mode: 'drag', vx: 0, vy: 0, platform: -1, target: -1, timer: 0 }
}

/** 마우스를 놓는다. 놓기 직전 움직임(px/s)으로 던지고, 바닥에 닿을 때까지 떨어진다 */
export function releasePet(
  state: PetState,
  throwVx: number,
  throwVy: number,
  config: PetConfig = DEFAULT_PET_CONFIG
): PetState {
  const limit = config.maxThrowSpeed
  const vx = clamp(Number.isFinite(throwVx) ? throwVx : 0, -limit, limit)
  const vy = clamp(Number.isFinite(throwVy) ? throwVy : 0, -limit, limit)
  const facing: 1 | -1 = vx > 1 ? 1 : vx < -1 ? -1 : state.facing
  return { ...state, mode: 'fall', vx, vy, facing, platform: -1, target: -1, timer: 0 }
}

/** 애니메이션 없이(동작 줄이기·멈춤 중) 바닥에 닿을 때까지 한 번에 진행한다 */
export function settlePet(
  state: PetState,
  platforms: Platform[],
  area: PetArea,
  config: PetConfig = DEFAULT_PET_CONFIG,
  random: Random = Math.random
): PetState {
  let current = state
  for (let i = 0; i < 600 && (current.mode === 'fall' || current.mode === 'jump'); i += 1) {
    current = stepPet(current, 1 / 60, platforms, area, config, random)
  }
  return current
}

// ─── 유영 (물속 마을) ─────────────────────────────────────

export interface SwimConfig {
  /** 한 번 발차기할 때 속도 [최소, 최대] (px/s) */
  strokeSpeed: [number, number]
  /** 발차기 사이 시간 [최소, 최대] (초) */
  strokeSeconds: [number, number]
  /** 물의 저항 (1초에 속도가 e^-drag 배로 준다) */
  waterDrag: number
  /** 지면에서 가장 높은 곳보다 이만큼 위까지 헤엄친다 (카드 위쪽 글자를 가리지 않게) */
  depth: number
  /** 해저에서 띄우는 거리 */
  seabedGap: number
  /** 위·아래 경계에 이만큼 가까우면 반대쪽으로 헤엄친다 */
  edgeRoom: number
  /** 마우스로 던질 때 최대 속도 (물속이라 땅보다 느리다) */
  maxThrowSpeed: number
  /** 기뻐서 위로 솟구치는 속도 */
  cheerSpeed: number
}

export const DEFAULT_SWIM_CONFIG: SwimConfig = {
  strokeSpeed: [34, 68],
  strokeSeconds: [1.4, 3.2],
  waterDrag: 1.1,
  depth: 48,
  seabedGap: 2,
  edgeRoom: 14,
  maxThrowSpeed: 420,
  cheerSpeed: 170
}

/** 헤엄칠 수 있는 범위: 위 경계(펫 위쪽 y)와 x(펫 가운데)마다 아래 경계(펫 위쪽 y) */
export function swimBounds(
  floor: Platform,
  config: PetConfig = DEFAULT_PET_CONFIG,
  swim: SwimConfig = DEFAULT_SWIM_CONFIG
): { top: number; bottomAt: (centerX: number) => number } {
  let highest = Number.POSITIVE_INFINITY
  for (let x = floor.left; x <= floor.right; x += 8) highest = Math.min(highest, groundAt(floor, x))
  const bottomAt = (centerX: number): number =>
    groundAt(floor, clamp(centerX, floor.left, floor.right)) - config.height - swim.seabedGap
  return { top: Math.max(0, highest - config.height - swim.depth), bottomAt }
}

/** 물속 마을로 바뀌었을 때: 지금 자리에서 유영을 시작한다 (곧 첫 발차기) */
export function toSwimming(state: PetState): PetState {
  if (state.mode === 'swim' || state.mode === 'drag') return state
  return {
    ...state,
    mode: 'swim',
    platform: -1,
    target: -1,
    vx: state.vx * 0.3,
    vy: Math.min(0, state.vy) * 0.3,
    timer: 0.3
  }
}

/** 물속 마을이 아니게 되었을 때: 유영을 멈추고 지면으로 떨어진다 */
export function toLand(state: PetState): PetState {
  if (state.mode !== 'swim') return state
  return { ...state, mode: 'fall', vx: 0, vy: 0, platform: -1, target: -1, timer: 0 }
}

/** 다음 발차기 속도: 앞으로(대개 보던 쪽) 비스듬히, 위·아래 경계나 좌우 끝에 가까우면 반대쪽으로 */
function strokeVelocity(
  state: PetState,
  bounds: { top: number; bottomAt: (centerX: number) => number },
  area: PetArea,
  config: PetConfig,
  swim: SwimConfig,
  random: Random
): { vx: number; vy: number } {
  const maxX = area.width - config.width
  let dirX: 1 | -1 = random() < 0.7 ? state.facing : state.facing > 0 ? -1 : 1
  if (state.x < 40) dirX = 1
  else if (state.x > maxX - 40) dirX = -1
  const angle = (random() * 2 - 1) * 0.6
  let dirY = Math.sin(angle)
  const floorY = bounds.bottomAt(state.x + config.width / 2)
  if (state.y - bounds.top < swim.edgeRoom) dirY = Math.abs(dirY) + 0.25
  else if (floorY - state.y < swim.edgeRoom) dirY = -Math.abs(dirY) - 0.25
  const speed = between(swim.strokeSpeed, random)
  return { vx: dirX * Math.cos(angle) * speed, vy: dirY * speed }
}

/** 물속에서 한 프레임 진행: 발차기 → 저항으로 감속, 좌우 끝·해저에서 튕기고 위 경계 아래로 머문다 */
export function stepSwim(
  state: PetState,
  elapsedSeconds: number,
  platforms: Platform[],
  area: PetArea,
  config: PetConfig = DEFAULT_PET_CONFIG,
  swim: SwimConfig = DEFAULT_SWIM_CONFIG,
  random: Random = Math.random
): PetState {
  const dt = clamp(elapsedSeconds, 0, config.maxStep)
  const floor = platforms[0]
  if (!floor || state.mode === 'drag') return state
  const bounds = swimBounds(floor, config, swim)

  let { vx, vy } = state
  let timer = state.timer - dt
  if (timer <= 0) {
    ;({ vx, vy } = strokeVelocity(state, bounds, area, config, swim, random))
    timer = between(swim.strokeSeconds, random)
  }
  const decay = Math.exp(-swim.waterDrag * dt)
  vx *= decay
  vy *= decay

  let x = state.x + vx * dt
  const maxX = area.width - config.width
  if (maxX > 0 && x < 0) {
    x = 0
    vx = Math.abs(vx)
  } else if (maxX > 0 && x > maxX) {
    x = maxX
    vx = -Math.abs(vx)
  }
  let y = state.y + vy * dt
  const floorY = bounds.bottomAt(x + config.width / 2)
  if (y > floorY) {
    y = floorY
    vy = -Math.abs(vy) * 0.4
  } else if (y < bounds.top) {
    // 던져서 위로 나가면 천천히 물속으로 돌아온다
    y = Math.max(y, bounds.top - 40)
    vy = Math.max(vy, 0) + 160 * dt
  }
  const facing: 1 | -1 = vx > 3 ? 1 : vx < -3 ? -1 : state.facing
  return { ...state, x, y, vx, vy, timer, facing, mode: 'swim', platform: -1, target: -1 }
}

/** 물속에서 마우스를 놓는다: 던진 쪽으로 미끄러지다 다시 헤엄친다 */
export function releaseSwimmer(
  state: PetState,
  throwVx: number,
  throwVy: number,
  swim: SwimConfig = DEFAULT_SWIM_CONFIG
): PetState {
  const limit = swim.maxThrowSpeed
  const vx = clamp(Number.isFinite(throwVx) ? throwVx : 0, -limit, limit)
  const vy = clamp(Number.isFinite(throwVy) ? throwVy : 0, -limit, limit)
  const facing: 1 | -1 = vx > 1 ? 1 : vx < -1 ? -1 : state.facing
  return { ...state, mode: 'swim', vx, vy, facing, platform: -1, target: -1, timer: 1.2 }
}

/** 물속에서 기뻐하면 위로 쭉 솟구친다 (잡혀 있으면 그대로) */
export function cheerSwimmer(state: PetState, swim: SwimConfig = DEFAULT_SWIM_CONFIG): PetState {
  if (state.mode !== 'swim') return state
  return { ...state, vx: state.vx * 0.3, vy: -swim.cheerSpeed, timer: 1.2 }
}
