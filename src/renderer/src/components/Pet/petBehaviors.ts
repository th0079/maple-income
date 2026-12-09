import {
  DEFAULT_PET_CONFIG,
  DEFAULT_SWIM_CONFIG,
  type PetConfig,
  type SwimConfig
} from './petPhysics'

/**
 * 28종 메이플스토리 펫 각각의 고유 움직임 프로필.
 * - locomotion: 'ground'는 지형 위를 걷고 뛰며, 'air'는 육지 마을에서도 공중에 떠서 날거나 유영한다
 * - motion: CSS 키프레임 모션 원형(index.css data-pet-motion)
 * - idleMs / moveMs: 같은 원형 안에서도 펫마다 다른 리듬·박자(ms)
 * - config / swim: petPhysics.ts의 순수 물리 파라미터 (속도·점프 빈도/높이·중력·비행 추진력)
 */

export type PetLocomotion = 'ground' | 'air'

export type PetMotionKind =
  | 'crawl'
  | 'jelly'
  | 'trot'
  | 'waddle'
  | 'stomp'
  | 'stride'
  | 'bound'
  | 'clockwork'
  | 'flap'
  | 'float'
  | 'glide'

export interface PetBehavior {
  locomotion: PetLocomotion
  motion: PetMotionKind
  /** 대기(idle) 애니메이션 주기 (ms) */
  idleMs: number
  /** 이동(walk · swim) 애니메이션 주기 (ms) */
  moveMs: number
  config: PetConfig
  swim: SwimConfig
}

interface PetBehaviorSpec {
  locomotion: PetLocomotion
  motion: PetMotionKind
  idleMs: number
  moveMs: number
  config?: Partial<PetConfig>
  swim?: Partial<SwimConfig>
}

function makeBehavior(spec: PetBehaviorSpec): PetBehavior {
  return {
    locomotion: spec.locomotion,
    motion: spec.motion,
    idleMs: spec.idleMs,
    moveMs: spec.moveMs,
    config: { ...DEFAULT_PET_CONFIG, ...spec.config },
    swim: { ...DEFAULT_SWIM_CONFIG, ...spec.swim }
  }
}

export const PET_BEHAVIORS: Record<string, PetBehavior> = {
  // 달팽이: 느긋하게 기어가며 제자리 점프를 하지 않는다
  snail: makeBehavior({
    locomotion: 'ground',
    motion: 'crawl',
    idleMs: 2400,
    moveMs: 920,
    config: {
      walkSpeed: 16,
      idleSeconds: [2.0, 4.2],
      walkSeconds: [4.0, 8.0],
      hopRate: 0,
      hopHeight: 16
    }
  }),
  // 슬라임: 말랑하게 통통 튀어 오르며 이동한다
  slime: makeBehavior({
    locomotion: 'ground',
    motion: 'jelly',
    idleMs: 1350,
    moveMs: 420,
    config: {
      walkSpeed: 34,
      gravity: 1500,
      hopRate: 0.78,
      hopHeight: 30,
      cheerHeight: 50
    }
  }),
  // 주황버섯: 리듬감 있게 폴짝폴짝 뛰며 돌아다닌다
  'orange-mushroom': makeBehavior({
    locomotion: 'ground',
    motion: 'jelly',
    idleMs: 1500,
    moveMs: 460,
    config: {
      walkSpeed: 40,
      gravity: 1620,
      hopRate: 0.65,
      hopHeight: 34,
      cheerHeight: 50
    }
  }),
  // 리본돼지: 경쾌하고 빠르게 종종걸음으로 달린다
  'ribbon-pig': makeBehavior({
    locomotion: 'ground',
    motion: 'trot',
    idleMs: 1300,
    moveMs: 320,
    config: {
      walkSpeed: 64,
      idleSeconds: [0.8, 2.0],
      walkSeconds: [2.2, 4.8],
      hopRate: 0.24,
      hopHeight: 24
    }
  }),
  // 스텀프: 묵직하고 느린 나무 걸음으로 가끔씩만 뛴다
  stump: makeBehavior({
    locomotion: 'ground',
    motion: 'stomp',
    idleMs: 2500,
    moveMs: 740,
    config: {
      walkSpeed: 22,
      gravity: 2000,
      idleSeconds: [2.0, 4.4],
      walkSeconds: [2.5, 5.5],
      hopRate: 0.04,
      hopHeight: 16
    }
  }),
  // 이블아이: 지면에 바짝 붙어 스르륵 기어가다 가끔 톡 뛰어오른다
  'evil-eye': makeBehavior({
    locomotion: 'ground',
    motion: 'crawl',
    idleMs: 1700,
    moveMs: 480,
    config: {
      walkSpeed: 48,
      idleSeconds: [1.0, 2.8],
      walkSeconds: [1.8, 3.8],
      hopRate: 0.22,
      hopHeight: 28
    }
  }),
  // 와일드보어: 짧게 멈췄다가 빠르게 돌진한다
  'wild-boar': makeBehavior({
    locomotion: 'ground',
    motion: 'trot',
    idleMs: 1150,
    moveMs: 250,
    config: {
      walkSpeed: 88,
      idleSeconds: [0.7, 1.8],
      walkSeconds: [1.4, 3.0],
      hopRate: 0.14,
      hopHeight: 22
    }
  }),
  // 페페: 뒤뚱뒤뚱 펭귄 걸음으로 아장아장 걷는다
  pepe: makeBehavior({
    locomotion: 'ground',
    motion: 'waddle',
    idleMs: 1650,
    moveMs: 520,
    config: {
      walkSpeed: 34,
      hopRate: 0.18,
      hopHeight: 22
    }
  }),
  // 예티: 무거운 발걸음으로 쿵쿵 걸어 다닌다
  yeti: makeBehavior({
    locomotion: 'ground',
    motion: 'stomp',
    idleMs: 2200,
    moveMs: 680,
    config: {
      walkSpeed: 28,
      gravity: 2150,
      idleSeconds: [1.8, 3.8],
      hopRate: 0.08,
      hopHeight: 20
    }
  }),
  // 스티지: 작은 박쥐 날개로 낮고 차분하게 날아다닌다
  stirge: makeBehavior({
    locomotion: 'air',
    motion: 'flap',
    idleMs: 1050,
    moveMs: 820,
    swim: {
      strokeSpeed: [20, 36],
      strokeSeconds: [1.6, 3.0],
      waterDrag: 1.8,
      depth: 32,
      seabedGap: 6,
      edgeRoom: 7
    }
  }),
  // 모래토끼: 사막 토끼처럼 경쾌하게 깡총깡총 뛴다
  'sand-rabbit': makeBehavior({
    locomotion: 'ground',
    motion: 'bound',
    idleMs: 1200,
    moveMs: 380,
    config: {
      walkSpeed: 54,
      gravity: 1620,
      idleSeconds: [0.9, 2.4],
      hopRate: 0.85,
      hopHeight: 36,
      cheerHeight: 52
    }
  }),
  // 카투스: 화분 몸을 뒤뚱거리며 천천히 걷다 가끔 통 뛴다
  cactus: makeBehavior({
    locomotion: 'ground',
    motion: 'waddle',
    idleMs: 1950,
    moveMs: 580,
    config: {
      walkSpeed: 26,
      idleSeconds: [1.8, 4.0],
      hopRate: 0.22,
      hopHeight: 24
    }
  }),
  // 팬더테니: 태엽 감긴 장난감처럼 절도 있게 행진한다
  'panda-teddy': makeBehavior({
    locomotion: 'ground',
    motion: 'clockwork',
    idleMs: 1600,
    moveMs: 440,
    config: {
      walkSpeed: 46,
      idleSeconds: [1.5, 2.8],
      walkSeconds: [1.6, 3.0],
      hopRate: 0.1,
      hopHeight: 20
    }
  }),
  // 로보토이: 기계 장치처럼 일정하고 재빠르게 움직인다
  'robo-toy': makeBehavior({
    locomotion: 'ground',
    motion: 'clockwork',
    idleMs: 1400,
    moveMs: 360,
    config: {
      walkSpeed: 54,
      idleSeconds: [1.2, 2.6],
      walkSeconds: [2.2, 4.2],
      hopRate: 0.05,
      hopHeight: 18
    }
  }),
  // 핑크빈: 통통 튀는 장난꾸러기 발걸음과 큰 점프
  'pink-bean': makeBehavior({
    locomotion: 'ground',
    motion: 'jelly',
    idleMs: 1250,
    moveMs: 400,
    config: {
      walkSpeed: 50,
      gravity: 1520,
      idleSeconds: [0.9, 2.3],
      hopRate: 0.56,
      hopHeight: 38,
      cheerHeight: 54
    }
  }),
  // 스쿠버 페페: 땅에서는 오리발로 뒤뚱거리지만 물속(아쿠아리움)에서는 재빠르게 헤엄친다
  'scuba-pepe': makeBehavior({
    locomotion: 'ground',
    motion: 'waddle',
    idleMs: 1750,
    moveMs: 560,
    config: {
      walkSpeed: 30,
      hopRate: 0.14,
      hopHeight: 20
    },
    swim: {
      strokeSpeed: [54, 92],
      strokeSeconds: [0.9, 2.0],
      waterDrag: 1.0
    }
  }),
  // 버블피쉬: 물방울처럼 둥실둥실 떠다니며 유영한다
  'bubble-fish': makeBehavior({
    locomotion: 'air',
    motion: 'glide',
    idleMs: 1600,
    moveMs: 1350,
    swim: {
      strokeSpeed: [30, 58],
      strokeSeconds: [1.1, 2.4],
      waterDrag: 1.0,
      depth: 52,
      seabedGap: 6
    }
  }),
  // 피아누스: 거대 심해 보스답게 느긋하고 묵직하게 떠서 미끄러진다
  pianus: makeBehavior({
    locomotion: 'air',
    motion: 'glide',
    idleMs: 2300,
    moveMs: 2100,
    swim: {
      strokeSpeed: [18, 34],
      strokeSeconds: [1.8, 3.6],
      waterDrag: 0.85,
      depth: 44,
      seabedGap: 4
    }
  }),
  // 레드 와이번: 큰 날개를 느긋하고 작게 저으며 낮게 활공한다
  'red-wyvern': makeBehavior({
    locomotion: 'air',
    motion: 'flap',
    idleMs: 1350,
    moveMs: 1100,
    swim: {
      strokeSpeed: [22, 40],
      strokeSeconds: [1.8, 3.4],
      waterDrag: 1.5,
      depth: 36,
      seabedGap: 8,
      edgeRoom: 8
    }
  }),
  // 블루 켄타우로스: 빠른 질주와 높은 도약으로 지형을 내달린다
  'blue-centaur': makeBehavior({
    locomotion: 'ground',
    motion: 'trot',
    idleMs: 1550,
    moveMs: 310,
    config: {
      walkSpeed: 82,
      gravity: 1750,
      idleSeconds: [1.0, 2.4],
      hopRate: 0.34,
      hopHeight: 34,
      cheerHeight: 50
    }
  }),
  // 혼테일: 세 머리의 거대 드래곤 보스답게 묵직하고 위엄 있게 거닌다
  horntail: makeBehavior({
    locomotion: 'ground',
    motion: 'stomp',
    idleMs: 2400,
    moveMs: 760,
    config: {
      walkSpeed: 24,
      gravity: 2250,
      idleSeconds: [2.2, 4.4],
      hopRate: 0.06,
      hopHeight: 22
    }
  }),
  // 도라지: 작은 뿌리 다리로 재빠르게 종종 뛰며 장난스럽게 돌아다닌다
  doraji: makeBehavior({
    locomotion: 'ground',
    motion: 'bound',
    idleMs: 1300,
    moveMs: 350,
    config: {
      walkSpeed: 58,
      idleSeconds: [0.9, 2.1],
      hopRate: 0.44,
      hopHeight: 28
    }
  }),
  // 판다: 무릉 무도가처럼 경쾌하고 높이 도약한다
  panda: makeBehavior({
    locomotion: 'ground',
    motion: 'bound',
    idleMs: 1450,
    moveMs: 390,
    config: {
      walkSpeed: 56,
      gravity: 1650,
      hopRate: 0.5,
      hopHeight: 40,
      cheerHeight: 54
    }
  }),
  // 루나 픽시: 달빛 유령처럼 사뿐사뿐 공중에 떠다닌다
  'lunar-pixie': makeBehavior({
    locomotion: 'air',
    motion: 'float',
    idleMs: 2000,
    moveMs: 1700,
    swim: {
      strokeSpeed: [26, 48],
      strokeSeconds: [1.3, 2.8],
      waterDrag: 0.9,
      depth: 58,
      seabedGap: 8
    }
  }),
  // 호문쿨루: 연금술 부유체처럼 통통 떠서 여기저기 살핀다
  homunculus: makeBehavior({
    locomotion: 'air',
    motion: 'float',
    idleMs: 1750,
    moveMs: 1450,
    swim: {
      strokeSpeed: [32, 56],
      strokeSeconds: [1.1, 2.3],
      waterDrag: 1.15,
      depth: 54,
      seabedGap: 6
    }
  }),
  // 추억의 사제: 지면을 따라 고요하고 차분한 걸음으로 거닌다
  'memory-monk': makeBehavior({
    locomotion: 'ground',
    motion: 'stride',
    idleMs: 2400,
    moveMs: 680,
    config: {
      walkSpeed: 28,
      gravity: 1900,
      idleSeconds: [2.0, 4.2],
      walkSeconds: [2.4, 5.0],
      hopRate: 0.03,
      hopHeight: 16
    }
  }),
  // 주니어 발록: 날개를 차분하게 저으며 지면 위를 낮게 순회한다
  'jr-balrog': makeBehavior({
    locomotion: 'air',
    motion: 'flap',
    idleMs: 1200,
    moveMs: 960,
    swim: {
      strokeSpeed: [18, 34],
      strokeSeconds: [1.7, 3.2],
      waterDrag: 1.65,
      depth: 30,
      seabedGap: 6,
      edgeRoom: 7
    }
  }),
  // 자쿰: 고대 석상 보스답게 땅 위를 느리고 묵직하게 걸어 다닌다
  zakum: makeBehavior({
    locomotion: 'ground',
    motion: 'stomp',
    idleMs: 2900,
    moveMs: 880,
    config: {
      walkSpeed: 18,
      gravity: 2400,
      idleSeconds: [2.5, 5.0],
      walkSeconds: [1.6, 3.4],
      hopRate: 0,
      hopHeight: 16
    }
  })
}

const FALLBACK_BEHAVIOR: PetBehavior = makeBehavior({
  locomotion: 'ground',
  motion: 'jelly',
  idleMs: 1600,
  moveMs: 420
})

/** 펫 id의 고유 움직임 프로필 (알 수 없는 id면 기본 움직임) */
export function getPetBehavior(petId: string): PetBehavior {
  return PET_BEHAVIORS[petId] ?? FALLBACK_BEHAVIOR
}
