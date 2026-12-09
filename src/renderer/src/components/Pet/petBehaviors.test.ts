import { describe, expect, it } from 'vitest'
import { PETS } from '@shared/attendance'
import { getPetBehavior, PET_BEHAVIORS } from './petBehaviors'
import { spawnPet, stepPet, stepSwim, toSwimming, type Platform } from './petPhysics'

const FLOOR: Platform = {
  left: 0,
  right: 480,
  top: 150,
  surface: (x) => 150 + Math.sin(x / 60) * 18
}
const AREA = { width: 480, bottom: 190 }

describe('펫별 고유 움직임 프로필', () => {
  it('모든 펫에 고유 움직임 프로필이 정의되어 있고 불필요한 잔여 항목이 없다', () => {
    const petIds = PETS.map((pet) => pet.id).sort()
    const behaviorIds = Object.keys(PET_BEHAVIORS).sort()
    expect(behaviorIds).toEqual(petIds)

    // 펫마다 고유 파라미터가 달라 단조롭지 않다
    const signatures = new Set(
      PETS.map((pet) => {
        const b = getPetBehavior(pet.id)
        return `${b.locomotion}:${b.motion}:${b.idleMs}:${b.moveMs}:${b.config.walkSpeed}:${b.config.hopRate}:${b.swim.strokeSpeed.join('-')}`
      })
    )
    expect(signatures.size).toBe(PETS.length)
  })

  it('지상형과 공중/부유형 펫의 물리 파라미터가 유효하고 성격에 맞다', () => {
    for (const pet of PETS) {
      const b = getPetBehavior(pet.id)
      expect(b.idleMs, pet.id).toBeGreaterThan(0)
      expect(b.moveMs, pet.id).toBeGreaterThan(0)
      expect(b.config.walkSpeed, pet.id).toBeGreaterThan(0)
      expect(b.config.gravity, pet.id).toBeGreaterThan(0)
      expect(b.config.idleSeconds[0], pet.id).toBeLessThanOrEqual(b.config.idleSeconds[1])
      expect(b.config.walkSeconds[0], pet.id).toBeLessThanOrEqual(b.config.walkSeconds[1])
      expect(b.swim.strokeSpeed[0], pet.id).toBeLessThanOrEqual(b.swim.strokeSpeed[1])
      expect(b.swim.strokeSeconds[0], pet.id).toBeLessThanOrEqual(b.swim.strokeSeconds[1])
    }

    expect(getPetBehavior('snail').config.hopRate).toBe(0)
    expect(getPetBehavior('snail').config.walkSpeed).toBeLessThan(
      getPetBehavior('wild-boar').config.walkSpeed
    )
    expect(getPetBehavior('slime').config.hopRate).toBeGreaterThan(0.5)
    expect(getPetBehavior('stirge').locomotion).toBe('air')
    expect(getPetBehavior('memory-monk').locomotion).toBe('ground')
    expect(getPetBehavior('zakum').locomotion).toBe('ground')
    expect(getPetBehavior('zakum').config.hopRate).toBe(0)
    // 날개로 나는 펫들은 산만하지 않도록 이동 속도·비행 범위·날갯짓 주기를 차분하게 유지한다
    for (const wingedId of ['stirge', 'red-wyvern', 'jr-balrog']) {
      const winged = getPetBehavior(wingedId)
      expect(winged.locomotion, wingedId).toBe('air')
      expect(winged.motion, wingedId).toBe('flap')
      expect(winged.moveMs, wingedId).toBeGreaterThanOrEqual(800)
      expect(winged.swim.strokeSpeed[1], wingedId).toBeLessThanOrEqual(45)
      expect(winged.swim.depth, wingedId).toBeLessThanOrEqual(40)
    }
    // 알 수 없는 id는 안전한 기본 움직임으로 폴백한다
    expect(getPetBehavior('unknown-pet').config.walkSpeed).toBeGreaterThan(0)
  })

  it('28종 모든 펫 프로필로 300프레임을 시뮬레이션해도 경계 안에서 안정적으로 움직인다', () => {
    for (const pet of PETS) {
      const b = getPetBehavior(pet.id)
      let seed = 17
      const pseudo = (): number => {
        seed = (seed * 9301 + 49297) % 233280
        return seed / 233280
      }
      let state = spawnPet([FLOOR], b.config, pseudo)
      if (b.locomotion === 'air') state = toSwimming(state)
      for (let i = 0; i < 300; i += 1) {
        state =
          b.locomotion === 'air'
            ? stepSwim(state, 1 / 60, [FLOOR], AREA, b.config, b.swim, pseudo)
            : stepPet(state, 1 / 60, [FLOOR], AREA, b.config, pseudo)
        expect(Number.isFinite(state.x), pet.id).toBe(true)
        expect(Number.isFinite(state.y), pet.id).toBe(true)
        expect(state.x, pet.id).toBeGreaterThanOrEqual(0)
        expect(state.x + b.config.width, pet.id).toBeLessThanOrEqual(AREA.width)
        expect(state.y, pet.id).toBeGreaterThanOrEqual(0)
        expect(state.y + b.config.height, pet.id).toBeLessThanOrEqual(AREA.bottom)
      }
    }
  })
})
