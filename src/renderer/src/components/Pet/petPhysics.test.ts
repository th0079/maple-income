import { describe, expect, it } from 'vitest'
import {
  cheerPet,
  cheerSwimmer,
  DEFAULT_PET_CONFIG,
  DEFAULT_SWIM_CONFIG,
  findJumpTarget,
  grabPet,
  releasePet,
  releaseSwimmer,
  settlePet,
  spawnPet,
  stepPet,
  stepSwim,
  swimBounds,
  toLand,
  toSwimming,
  type PetState,
  type Platform
} from './petPhysics'

const { width, height } = DEFAULT_PET_CONFIG
/** 발판 높이 (위쪽 끝과 떨어져 있어야 점프가 천장에 닿지 않는다) */
const TOP = 240
/** 펫이 다니는 영역 (넉넉한 폭) */
const AREA = { width: 2000, bottom: 800 }
/** 대시보드 윗줄처럼 같은 높이에 16px 틈을 두고 나란한 카드 4장 */
const ROW: Platform[] = [
  { left: 0, right: 200, top: TOP },
  { left: 216, right: 416, top: TOP },
  { left: 432, right: 632, top: TOP },
  { left: 648, right: 1048, top: TOP }
]
/** 좁은 화면: 같은 폭으로 위아래로 쌓인 카드 */
const STACK: Platform[] = [
  { left: 0, right: 300, top: TOP },
  { left: 0, right: 300, top: TOP + 220 },
  { left: 0, right: 300, top: TOP + 440 }
]

/** 정해진 값을 차례로 돌려주는 난수 (다 쓰면 마지막 값을 반복) */
function sequence(...values: number[]): () => number {
  let index = 0
  return () => values[Math.min(index++, values.length - 1)]
}

function run(
  state: PetState,
  platforms: Platform[],
  seconds: number,
  random: () => number,
  bottom = 800,
  width = 2000
): PetState[] {
  const frames: PetState[] = []
  let current = state
  for (let t = 0; t < seconds; t += 1 / 60) {
    current = stepPet(current, 1 / 60, platforms, { width, bottom }, DEFAULT_PET_CONFIG, random)
    frames.push(current)
  }
  return frames
}

const walkingRight = (platforms: Platform[], index: number, x: number): PetState => ({
  x,
  y: platforms[index].top - height,
  vx: 0,
  vy: 0,
  mode: 'walk',
  facing: 1,
  platform: index,
  target: -1,
  timer: 30
})

describe('펫 물리', () => {
  it('첫 번째 바닥 왼쪽 안쪽에 서서 시작한다 (긴 바닥이어도)', () => {
    const pet = spawnPet(ROW)
    expect(pet).toMatchObject({ mode: 'idle', platform: 0, y: TOP - height, x: 80 })
    const longFloor: Platform[] = [{ left: 10, right: 1040, top: 200 }]
    expect(spawnPet(longFloor).x).toBe(90)
    const narrow: Platform[] = [{ left: 0, right: 100, top: 200 }]
    expect(spawnPet(narrow).x).toBe((100 - width) / 2)
  })

  it('걷는 동안 카드 윗변에 붙어 있고 카드 밖으로 나가지 않는다', () => {
    const frames = run(walkingRight(ROW, 0, 100), ROW, 1, sequence(0.99))
    for (const frame of frames.filter((f) => f.mode === 'walk')) {
      expect(frame.y).toBe(TOP - height)
      expect(frame.x + width).toBeLessThanOrEqual(200)
    }
  })

  it('끝에 닿으면 옆 카드로 포물선 점프해 틈을 건너 착지한다', () => {
    const frames = run(walkingRight(ROW, 0, 200 - width - 2), ROW, 2, sequence(0))
    const jumping = frames.filter((f) => f.mode === 'jump')
    expect(jumping.length).toBeGreaterThan(5)
    // 위로 솟았다가 내려온다
    expect(Math.min(...jumping.map((f) => f.y))).toBeLessThan(TOP - height - 5)
    const landed = frames.find(
      (f, i) => i > 0 && frames[i - 1].mode === 'jump' && f.mode === 'idle'
    )
    expect(landed).toMatchObject({ platform: 1, y: TOP - height })
    expect(landed!.x).toBeGreaterThanOrEqual(216)
  })

  it('좁은 화면에서는 아래 카드로 뛰어내린다', () => {
    expect(findJumpTarget(STACK, 0, 1, 300 - width)).toMatchObject({ platform: 1 })
    const frames = run(walkingRight(STACK, 0, 300 - width - 2), STACK, 2, sequence(0))
    expect(frames.some((f) => f.mode === 'idle' && f.platform === 1)).toBe(true)
  })

  it('갈 카드가 없으면 돌아선다', () => {
    const frames = run(walkingRight(ROW, 3, 1048 - width - 2), ROW, 0.2, sequence(0.99))
    expect(frames.some((f) => f.facing === -1)).toBe(true)
    expect(frames.every((f) => f.platform === 3)).toBe(true)
  })

  it('바닥 밖(카드 아래)에 놓으면 떨어졌다가 첫 번째 카드 안으로 다시 나온다', () => {
    const grabbed = { ...grabPet(spawnPet(ROW)), x: 900, y: 400 }
    const frames = run(releasePet(grabbed, 0, 0), ROW, 3, sequence(0.99), 300)
    const respawned = frames.findIndex((f) => f.mode === 'fall' && f.vx === 0 && f.x < 200)
    expect(respawned).toBeGreaterThan(0)
    expect(frames.slice(respawned).some((f) => f.mode === 'idle' && f.platform === 0)).toBe(true)
  })

  it('창 크기가 바뀌어 카드가 움직이면 새 윗변에 붙고, 카드 밖이 되면 떨어진다', () => {
    const standing = { ...walkingRight(ROW, 1, 300), mode: 'idle' as const, timer: 5 }
    const moved = ROW.map((p) => ({ ...p, top: p.top + 30 }))
    expect(stepPet(standing, 1 / 60, moved, AREA).y).toBe(TOP + 30 - height)
    const narrowed = ROW.map((p, i) => (i === 1 ? { ...p, right: 260 } : p))
    expect(stepPet(standing, 1 / 60, narrowed, AREA).mode).toBe('fall')
  })

  it('한 프레임이 길어도(창이 멈췄다 돌아옴) 조금씩만 움직인다', () => {
    const pet = walkingRight(ROW, 0, 50)
    const next = stepPet(pet, 5, ROW, AREA, DEFAULT_PET_CONFIG, sequence(0.99))
    expect(next.x - pet.x).toBeCloseTo(DEFAULT_PET_CONFIG.walkSpeed * DEFAULT_PET_CONFIG.maxStep)
  })

  it('걷다가 가끔 제자리에서 통 뛰고 같은 바닥에 내린다', () => {
    const frames = run(walkingRight(ROW, 0, 20), ROW, 1, sequence(0, 0.99))
    expect(frames[0]).toMatchObject({ mode: 'jump', target: 0 })
    expect(Math.min(...frames.map((f) => f.y))).toBeLessThan(TOP - height - 15)
    expect(frames.some((f) => f.mode === 'idle' && f.platform === 0)).toBe(true)
  })
})

describe('굴곡진 지면 (추세 그래프)', () => {
  /** 왼쪽 낮고(발 300) 오른쪽 높은(발 200) 비탈 */
  const slope: Platform = {
    left: 0,
    right: 400,
    top: 250,
    surface: (x) => 300 - (Math.min(Math.max(x, 0), 400) / 400) * 100
  }
  const area = { width: 400, bottom: 320 }

  it('걷는 동안 지면 굴곡을 따라 높이가 바뀐다', () => {
    const start = walkingRight([slope], 0, 40)
    const frames = run(start, [slope], 2, sequence(0.99), 320, 400)
    for (const frame of frames) {
      expect(frame.y).toBeCloseTo(slope.surface!(frame.x + width / 2) - height)
    }
    expect(frames[frames.length - 1].y).toBeLessThan(frames[0].y)
  })

  it('처음 나올 때도 지면 위에 선다', () => {
    const pet = spawnPet([slope])
    expect(pet.y).toBeCloseTo(slope.surface!(pet.x + width / 2) - height)
  })

  it('지면 속에 놓아도 지면 위로 올라선다', () => {
    const dropped = releasePet({ ...grabPet(spawnPet([slope])), x: 200, y: 290 }, 0, 0)
    const settled = settlePet(dropped, [slope], area, DEFAULT_PET_CONFIG, sequence(0.99))
    expect(settled).toMatchObject({ mode: 'idle', platform: 0 })
    expect(settled.y).toBeCloseTo(slope.surface!(settled.x + width / 2) - height)
  })

  it('위로 던지면 영역 위쪽 끝에서 튕겨 내려온다', () => {
    const thrown = releasePet({ ...grabPet(spawnPet([slope])), x: 100, y: 20 }, 0, -900)
    let current = thrown
    for (let i = 0; i < 300 && current.mode === 'fall'; i += 1) {
      current = stepPet(current, 1 / 60, [slope], area, DEFAULT_PET_CONFIG, sequence(0.99))
      expect(current.y).toBeGreaterThanOrEqual(0)
    }
    expect(current.mode).toBe('idle')
  })
})

describe('마우스로 잡기', () => {
  it('잡고 있는 동안은 물리가 멈춘다', () => {
    const grabbed = { ...grabPet(spawnPet(ROW)), x: 300, y: -100 }
    expect(stepPet(grabbed, 1 / 60, ROW, AREA)).toEqual(grabbed)
  })

  it('놓으면 떨어져 아래 바닥에 내린다', () => {
    const grabbed = { ...grabPet(spawnPet(ROW)), x: 300, y: -100 }
    const settled = settlePet(
      releasePet(grabbed, 0, 0),
      ROW,
      AREA,
      DEFAULT_PET_CONFIG,
      sequence(0.99)
    )
    expect(settled).toMatchObject({ mode: 'idle', platform: 1, y: TOP - height })
  })

  it('던진 방향을 보고, 던지는 속도는 제한한다', () => {
    const released = releasePet(grabPet(spawnPet(ROW)), -5000, 99999)
    expect(released).toMatchObject({ mode: 'fall', facing: -1 })
    expect(released.vx).toBe(-DEFAULT_PET_CONFIG.maxThrowSpeed)
    expect(released.vy).toBe(DEFAULT_PET_CONFIG.maxThrowSpeed)
    expect(releasePet(grabPet(spawnPet(ROW)), Number.NaN, 0).vx).toBe(0)
  })

  it('던져서 영역 오른쪽 끝에 닿으면 튕겨 돌아와 바닥에 내린다', () => {
    const area = { width: 1048, bottom: 800 }
    const thrown = releasePet({ ...grabPet(spawnPet(ROW)), x: 900, y: TOP - 80 }, 900, -200)
    let current = thrown
    let bounced = false
    for (let i = 0; i < 300 && current.mode === 'fall'; i += 1) {
      current = stepPet(current, 1 / 60, ROW, area, DEFAULT_PET_CONFIG, sequence(0.99))
      expect(current.x).toBeLessThanOrEqual(1048 - width)
      if (current.vx < 0) bounced = true
    }
    expect(bounced).toBe(true)
    expect(current).toMatchObject({ mode: 'idle', platform: 3 })
  })
})

describe('기뻐서 점프', () => {
  it('서 있으면 제자리에서 높이 뛰었다가 같은 바닥에 내린다', () => {
    const start = spawnPet(ROW)
    const cheered = cheerPet(start)
    expect(cheered).toMatchObject({ mode: 'jump', vx: 0, target: 0, platform: -1 })
    const frames = run(cheered, ROW, 2, sequence(0.99))
    const peak = Math.min(...frames.map((frame) => frame.y))
    expect(start.y - peak).toBeGreaterThan(DEFAULT_PET_CONFIG.cheerHeight - 4)
    const landed = frames.find((frame) => frame.mode === 'idle')
    expect(landed).toMatchObject({ platform: 0, x: start.x, y: start.y })
  })

  it('공중이거나 잡혀 있으면 그대로 둔다', () => {
    const held = grabPet(spawnPet(ROW))
    expect(cheerPet(held)).toBe(held)
    const falling = releasePet(held, 0, 0)
    expect(cheerPet(falling)).toBe(falling)
  })
})

describe('유영 (물속 마을)', () => {
  /** 물결 모양 해저 (펫 가운데 x마다 발이 닿는 높이) */
  const SEABED: Platform = {
    left: 0,
    right: 400,
    top: 160,
    surface: (x) => 160 + Math.sin(x / 40) * 20
  }
  const WATER_AREA = { width: 400, bottom: 200 }
  const swimmer = (patch: Partial<PetState> = {}): PetState => ({
    ...spawnPet([SEABED]),
    mode: 'swim',
    platform: -1,
    ...patch
  })

  it('헤엄칠 범위: 지면 가장 높은 곳보다 depth 위부터 x마다 해저 바로 위까지', () => {
    const bounds = swimBounds(SEABED)
    const highest = 140
    expect(bounds.top).toBeCloseTo(highest - height - DEFAULT_SWIM_CONFIG.depth, 0)
    expect(bounds.bottomAt(0)).toBeCloseTo(160 - height - DEFAULT_SWIM_CONFIG.seabedGap)
  })

  it('물속 마을이 되면 그 자리에서 유영을 시작하고, 물 밖 마을이 되면 떨어진다', () => {
    const walking = { ...spawnPet([SEABED]), mode: 'walk' as const }
    const swimming = toSwimming(walking)
    expect(swimming).toMatchObject({ mode: 'swim', platform: -1, x: walking.x, y: walking.y })
    expect(toSwimming(grabPet(walking)).mode).toBe('drag')
    expect(toLand(swimming)).toMatchObject({ mode: 'fall', vx: 0, vy: 0 })
    expect(toLand(walking)).toBe(walking)
  })

  it('오래 헤엄쳐도 좌우 끝·해저 안에 머물고 위 경계를 크게 넘지 않는다', () => {
    const bounds = swimBounds(SEABED)
    let state = swimmer({ x: 180, y: 90, timer: 0 })
    let random = 0.37
    const pseudo = (): number => {
      random = ((random * 9301 + 49297) % 233280) / 233280
      return random
    }
    for (let i = 0; i < 3000; i += 1) {
      state = stepSwim(
        state,
        1 / 60,
        [SEABED],
        WATER_AREA,
        DEFAULT_PET_CONFIG,
        DEFAULT_SWIM_CONFIG,
        pseudo
      )
      expect(state.mode).toBe('swim')
      expect(state.x).toBeGreaterThanOrEqual(0)
      expect(state.x).toBeLessThanOrEqual(WATER_AREA.width - width)
      expect(state.y).toBeLessThanOrEqual(bounds.bottomAt(state.x + width / 2) + 0.01)
      expect(state.y).toBeGreaterThanOrEqual(bounds.top - 40)
    }
  })

  it('발차기 뒤에는 물의 저항으로 점점 느려지고, 보는 쪽은 움직이는 쪽을 따른다', () => {
    const kicked = stepSwim(
      swimmer({ x: 180, y: 90, timer: 0, facing: 1 }),
      1 / 60,
      [SEABED],
      WATER_AREA,
      DEFAULT_PET_CONFIG,
      DEFAULT_SWIM_CONFIG,
      sequence(0.1, 0.5, 0.5, 0.5)
    )
    const speed = Math.hypot(kicked.vx, kicked.vy)
    expect(speed).toBeGreaterThan(DEFAULT_SWIM_CONFIG.strokeSpeed[0] * 0.9)
    expect(kicked.facing).toBe(1)
    const glided = stepSwim(kicked, 1 / 20, [SEABED], WATER_AREA)
    expect(Math.hypot(glided.vx, glided.vy)).toBeLessThan(speed)
  })

  it('좌우 끝 가까이에서는 안쪽으로, 해저 가까이에서는 위로 발차기한다', () => {
    const bounds = swimBounds(SEABED)
    const nearRight = stepSwim(
      swimmer({ x: WATER_AREA.width - width - 10, y: 90, timer: 0, facing: 1 }),
      0.001,
      [SEABED],
      WATER_AREA,
      DEFAULT_PET_CONFIG,
      DEFAULT_SWIM_CONFIG,
      sequence(0.1, 0.5, 0.5)
    )
    expect(nearRight.vx).toBeLessThan(0)
    const nearSeabed = stepSwim(
      swimmer({ x: 180, y: bounds.bottomAt(180 + width / 2) - 1, timer: 0 }),
      0.001,
      [SEABED],
      WATER_AREA,
      DEFAULT_PET_CONFIG,
      DEFAULT_SWIM_CONFIG,
      sequence(0.1, 0.9, 0.5)
    )
    expect(nearSeabed.vy).toBeLessThan(0)
  })

  it('물속에서 놓으면 던진 쪽으로 미끄러지고(속도 제한), 기뻐하면 위로 솟구친다', () => {
    const released = releaseSwimmer(grabPet(swimmer()), 2000, -50)
    expect(released).toMatchObject({
      mode: 'swim',
      vx: DEFAULT_SWIM_CONFIG.maxThrowSpeed,
      facing: 1
    })
    expect(cheerSwimmer(swimmer({ vx: 10 })).vy).toBe(-DEFAULT_SWIM_CONFIG.cheerSpeed)
    const dragged = grabPet(swimmer())
    expect(cheerSwimmer(dragged)).toBe(dragged)
  })
})
