import { describe, expect, it } from 'vitest'
import {
  FX_ORIGIN,
  createEmitterState,
  evalCurve,
  evalValue,
  getParticleSprite,
  prewarmEmitter,
  stepEmitter,
  type FxEmitter
} from './championStatueFx'
import { getChampionFxEffects, getChampionStatueOffset, getFxTextureImage } from './unionArtAssets'

const base: FxEmitter = {
  t: 0,
  g: 1,
  n: 4,
  bc: 1,
  br: 2,
  life: { k: 0, a: 1 },
  size: { k: 0, a: 100 }
}
const half = (): number => 0.5

describe('evalCurve', () => {
  const curve: [number, number, number, number, number, number][] = [
    [0, 0, 5, 5, 5, 5],
    [0, 0.5, 0, 0, 1, 1],
    [0.5, 1, 1, 1, 0, 0]
  ]

  it('구간 양 끝값과 베지어 중간값', () => {
    expect(evalCurve(curve, 0)).toBe(0)
    expect(evalCurve(curve, 0.25)).toBeCloseTo(0.5, 9)
    expect(evalCurve(curve, 0.5)).toBeCloseTo(1, 9)
    expect(evalCurve(curve, 1)).toBeCloseTo(0, 9)
  })

  it('범위를 벗어난 시간은 끝값으로 본다', () => {
    expect(evalCurve(curve, -1)).toBe(0)
    expect(evalCurve(curve, 2)).toBeCloseTo(0, 9)
    expect(evalCurve([], 0.5)).toBe(0)
  })
})

describe('evalValue', () => {
  it('상수·범위 난수·곡선·두 곡선 사이', () => {
    expect(evalValue({ k: 0, a: 3 }, 0.5, 0.5)).toBe(3)
    expect(evalValue({ k: 1, a: 10, b: 20 }, 0.5, 0.25)).toBe(12.5)
    const c: [number, number, number, number, number, number][][] = [[[0, 1, 2, 2, 2, 2]]]
    const d: [number, number, number, number, number, number][][] = [[[0, 1, 4, 4, 4, 4]]]
    expect(evalValue({ k: 2, m: [3], c }, 0.5, 0)).toBe(6)
    expect(evalValue({ k: 3, m: [1], c, d }, 0.5, 0.5)).toBe(3)
  })
})

describe('stepEmitter', () => {
  it('설정한 빈도로 내보내고 수명이 끝나면 뺀다', () => {
    const state = createEmitterState(base)
    stepEmitter(state, 0.01, half)
    expect(state.particles).toHaveLength(1)
    stepEmitter(state, 0.5, half)
    expect(state.particles).toHaveLength(2)
    stepEmitter(state, 0.6, half)
    expect(state.particles.every((particle) => particle.age < particle.life)).toBe(true)
  })

  it('동시 입자 수 한도를 넘지 않는다', () => {
    const state = createEmitterState({ ...base, bc: 10, br: 10, life: { k: 0, a: 100 } })
    prewarmEmitter(state, half, 3)
    expect(state.particles).toHaveLength(4)
  })

  it('음수 속도 + 각도 -90°는 위로 올라간다 (y가 작아진다)', () => {
    const state = createEmitterState({
      ...base,
      speed: { k: 0, a: -20 },
      angle: -Math.PI / 2,
      life: { k: 0, a: 10 }
    })
    stepEmitter(state, 0.01, half)
    const [particle] = state.particles
    expect(particle.y).toBe(FX_ORIGIN.y)
    stepEmitter(state, 1, half)
    expect(particle.y).toBeCloseTo(FX_ORIGIN.y - 20, 6)
  })
})

describe('getParticleSprite', () => {
  it('곡선으로 크기·투명도를 바꾸고 투명도는 0~1로 자른다', () => {
    const state = createEmitterState({
      ...base,
      aspect: [1, 0.2],
      scale: { k: 2, m: [1], c: [[[0, 1, 0.5, 0.5, 0.5, 0.5]]] },
      color: {
        k: 2,
        m: [1, 1, 1, 1],
        c: [[], [], [], [[0, 1, 2, 2, 2, 2]]]
      }
    })
    stepEmitter(state, 0.01, half)
    const sprite = getParticleSprite(state.def, state.particles[0])
    expect(sprite.width).toBe(50)
    expect(sprite.height).toBe(10)
    expect(sprite.alpha).toBe(1)
  })

  it('스프라이트 시트 칸은 시간에 따라 넘어간다', () => {
    const def: FxEmitter = {
      ...base,
      g: 4,
      frames: { k: 2, m: [1], c: [[[0, 1, 0, 0.3333, 0.6667, 1]]] },
      cycles: 1
    }
    const particle = createEmitterState(def)
    stepEmitter(particle, 0.01, half)
    const [item] = particle.particles
    item.age = item.life * 0.5
    expect(getParticleSprite(def, item).frame).toBe(8)
    item.age = item.life * 0.999
    expect(getParticleSprite(def, item).frame).toBe(15)
  })
})

describe('게임 효과 데이터', () => {
  it('직업군·등급마다 뒤·앞 효과가 있고 C등급·모르는 직업은 없다', () => {
    for (const className of ['아란', '비숍', '보우마스터', '나이트로드', '캡틴']) {
      for (const grade of ['B', 'A', 'S', 'SS', 'SSS']) {
        const effects = getChampionFxEffects(className, grade)
        expect(effects?.back.length).toBeGreaterThan(0)
        expect(effects?.front.length).toBeGreaterThan(0)
        for (const emitter of [...(effects?.back ?? []), ...(effects?.front ?? [])]) {
          expect(getFxTextureImage(emitter.t)).toBeTruthy()
        }
      }
    }
    expect(getChampionFxEffects('아란', 'C')).toBeNull()
    expect(getChampionFxEffects('없는 직업', 'SSS')).toBeNull()
  })

  it('석상 위치는 등급마다 다르고 빈 받침은 따로 있다', () => {
    expect(getChampionStatueOffset('아란', 'SSS')).toEqual([6, 17])
    expect(getChampionStatueOffset('아란', 'C')).toEqual([21, 69])
    expect(getChampionStatueOffset('없는 직업', 'SSS')).toEqual([21, 69])
  })
})
