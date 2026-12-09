/**
 * 유니온 챔피언 석상 뒤 안개·바닥 효과 — 게임 파티클 설정을 그대로 돌리는 작은 시뮬레이터.
 * 데이터는 championStatueFxData.json. 그리기는 ChampionStatue.tsx가 맡고 여기는 계산만 한다.
 * 좌표는 게임 슬롯 기준(182×338, y는 아래로), 시간은 초
 */

/** [구간 시작, 구간 끝, 베지어 값 4개] */
type CurveSegment = [number, number, number, number, number, number]
type Curve = CurveSegment[]

/** k 0 상수, 1 범위 난수, 2 곡선, 3 두 곡선 사이 난수 */
export type FxValue =
  | { k: 0; a: number }
  | { k: 1; a: number; b: number }
  | { k: 2; m: number[]; c: Curve[] }
  | { k: 3; m: number[]; c: Curve[]; d: Curve[] }

export interface FxEmitter {
  /** 입자 그림 번호 */
  t: number
  /** 스프라이트 시트 한 변의 칸 수 */
  g: number
  /** 동시에 있을 수 있는 입자 수 */
  n: number
  /** 한 번에 내보내는 수 */
  bc: number
  /** 초당 내보내는 횟수 */
  br: number
  life: FxValue
  size: FxValue
  aspect?: [number, number]
  pos?: [number, number]
  speed?: FxValue
  angle?: number
  rot?: FxValue
  spin?: FxValue
  rol?: FxValue
  circle?: {
    r: number
    th: number
    arc: number
    start: number
    rot: FxValue
    speed: number
    sx: number
    sy: number
  }
  noise?: { str: FxValue; limit: number; freq: number; field: number; scroll: number }
  color?: FxValue
  scale?: FxValue
  frames?: FxValue
  cycles?: number
}

export interface FxData {
  textures: number
  /** 석상 그림을 놓는 슬롯 좌표 */
  statues: Record<string, [number, number]>
  effects: Record<string, FxEmitter[]>
}

export interface FxParticle {
  age: number
  life: number
  x: number
  y: number
  vx: number
  vy: number
  rotation: number
  spin: number
  size: number
  /** 곡선 사이 난수 (입자마다 하나) */
  mix: number
  noiseStrength: number
  /** 노이즈 위상 — 입자마다 다르게 흔들린다 */
  phase: number
}

export interface FxEmitterState {
  def: FxEmitter
  particles: FxParticle[]
  /** 다음 분출까지 남은 시간 */
  wait: number
  time: number
}

/** 게임이 효과를 놓는 슬롯 좌표 */
export const FX_ORIGIN = { x: 91, y: 194 }

const DEGREE = Math.PI / 180

export function evalCurve(curve: Curve, t: number): number {
  if (curve.length === 0) return 0
  const time = Math.min(1, Math.max(0, t))
  const segment =
    curve.find(([begin, end]) => time >= begin && time <= end && end > begin) ??
    (time <= curve[0][0] ? curve[0] : curve[curve.length - 1])
  const [begin, end, p0, p1, p2, p3] = segment
  const u = end > begin ? Math.min(1, Math.max(0, (time - begin) / (end - begin))) : 1
  const v = 1 - u
  return v * v * v * p0 + 3 * v * v * u * p1 + 3 * v * u * u * p2 + u * u * u * p3
}

/** 값의 channel번째 성분을 t(0~1)에서 읽는다. mix는 난수 범위·두 곡선 사이 위치 (0~1) */
export function evalValue(value: FxValue, t: number, mix: number, channel = 0): number {
  switch (value.k) {
    case 0:
      return value.a
    case 1:
      return value.a + (value.b - value.a) * mix
    case 2:
      return evalCurve(value.c[channel] ?? [], t) * (value.m[channel] ?? 1)
    case 3: {
      const a = evalCurve(value.c[channel] ?? [], t)
      const b = evalCurve(value.d[channel] ?? [], t)
      return (a + (b - a) * mix) * (value.m[channel] ?? 1)
    }
  }
}

export function createEmitterState(def: FxEmitter): FxEmitterState {
  return { def, particles: [], wait: 0, time: 0 }
}

function spawn(def: FxEmitter, random: () => number): FxParticle {
  let x = FX_ORIGIN.x + (def.pos?.[0] ?? 0)
  let y = FX_ORIGIN.y + (def.pos?.[1] ?? 0)
  let vx = 0
  let vy = 0
  if (def.circle) {
    const { r, th, arc, start, rot, speed, sx, sy } = def.circle
    const angle = (start + random() * arc + evalValue(rot, 0, random())) * DEGREE
    const radius = r * (1 - th * random())
    x += Math.cos(angle) * radius * sx
    y += Math.sin(angle) * radius * sy
    vx += Math.cos(angle) * speed
    vy += Math.sin(angle) * speed
  }
  if (def.speed) {
    // 속도만 y가 위로 향한다 (게임 설정의 음수 속도 + 각도 -90°가 위로 피어오르는 안개)
    const speed = evalValue(def.speed, 0, random())
    vx += Math.cos(def.angle ?? 0) * speed
    vy -= Math.sin(def.angle ?? 0) * speed
  }
  return {
    age: 0,
    life: Math.max(0.01, evalValue(def.life, 0, random())),
    x,
    y,
    vx,
    vy,
    rotation: def.rot ? evalValue(def.rot, 0, random()) : 0,
    spin: def.spin ? evalValue(def.spin, 0, random()) : 0,
    size: evalValue(def.size, 0, random()),
    mix: random(),
    noiseStrength: def.noise ? evalValue(def.noise.str, 0, random()) : 0,
    phase: random() * Math.PI * 2
  }
}

/** 시간을 dt초 진행한다. 수명이 끝난 입자를 빼고, 설정한 빈도로 새 입자를 내보낸다 */
export function stepEmitter(state: FxEmitterState, dt: number, random: () => number): void {
  const { def } = state
  state.time += dt
  const noise = def.noise
  let write = 0
  for (const particle of state.particles) {
    particle.age += dt
    if (particle.age >= particle.life) continue
    particle.x += particle.vx * dt
    particle.y += particle.vy * dt
    if (noise) {
      // 게임의 노이즈 힘을 대신하는 부드러운 흔들림 (속도 한도 안에서 천천히 방향이 바뀐다)
      const speed = noise.limit * particle.noiseStrength
      const k = (noise.freq / noise.field) * Math.PI * 2
      const wave = state.time * noise.scroll * 0.5 + particle.phase
      particle.x += Math.sin(particle.y * k + wave) * speed * dt
      particle.y += Math.cos(particle.x * k + wave) * speed * dt
    }
    const t = particle.age / particle.life
    const lifetimeSpin = def.rol ? evalValue(def.rol, t, particle.mix) : 0
    particle.rotation += (particle.spin + lifetimeSpin) * dt
    state.particles[write] = particle
    write += 1
  }
  state.particles.length = write

  state.wait -= dt
  const interval = 1 / Math.max(0.01, def.br)
  while (state.wait <= 0) {
    state.wait += interval
    for (let i = 0; i < def.bc && state.particles.length < def.n; i += 1) {
      state.particles.push(spawn(def, random))
    }
  }
}

/** 화면을 그리기 전에 효과가 이미 돌고 있던 상태로 만든다 (게임의 prewarm) */
export function prewarmEmitter(state: FxEmitterState, random: () => number, seconds = 6): void {
  const dt = 1 / 15
  for (let time = 0; time < seconds; time += dt) stepEmitter(state, dt, random)
}

export interface FxSprite {
  /** 곡선을 적용한 크기·투명도 */
  width: number
  height: number
  alpha: number
  /** 시트 칸 번호 (시트가 아니면 0) */
  frame: number
}

/** 입자를 그릴 크기·투명도·시트 칸 */
export function getParticleSprite(def: FxEmitter, particle: FxParticle): FxSprite {
  const t = particle.age / particle.life
  const scale = def.scale ? evalValue(def.scale, t, particle.mix) : 1
  const size = particle.size * scale
  const alpha = def.color ? evalValue(def.color, t, particle.mix, 3) : 1
  const cells = def.g * def.g
  const frame =
    def.frames && cells > 1
      ? Math.min(
          cells - 1,
          Math.floor(evalValue(def.frames, t, particle.mix) * (def.cycles ?? 1) * cells) % cells
        )
      : 0
  return {
    width: size * (def.aspect?.[0] ?? 1),
    height: size * (def.aspect?.[1] ?? 1),
    alpha: Math.min(1, Math.max(0, alpha)),
    frame
  }
}
