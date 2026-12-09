import { describe, expect, it } from 'vitest'
import type { CharacterBossEntry } from '@shared/types'
import { getFirstRunSteps } from './firstRunSteps'

const boss = { bossKey: 'lucid-hard', partySize: 1 } as unknown as CharacterBossEntry

describe('getFirstRunSteps', () => {
  it('처음 실행하면 세 단계 모두 남고 보스 설정은 누를 수 없다', () => {
    expect(getFirstRunSteps({ hasApiKey: false, characters: [] })).toEqual([
      { id: 'apiKey', done: false, available: true },
      { id: 'character', done: false, available: true },
      { id: 'boss', done: false, available: false }
    ])
  })

  it('캐릭터를 등록하면 보스 설정을 누를 수 있다', () => {
    expect(getFirstRunSteps({ hasApiKey: true, characters: [{ bosses: [] }] })).toEqual([
      { id: 'apiKey', done: true, available: true },
      { id: 'character', done: true, available: true },
      { id: 'boss', done: false, available: true }
    ])
  })

  it('보스를 설정한 캐릭터가 있으면 API 키가 없어도 띄우지 않는다', () => {
    expect(
      getFirstRunSteps({ hasApiKey: false, characters: [{ bosses: [] }, { bosses: [boss] }] })
    ).toBeNull()
  })

  it('자동 모드 캐릭터는 보스가 비어 있어도 설정을 마친 것으로 본다', () => {
    expect(
      getFirstRunSteps({ hasApiKey: true, characters: [{ bosses: [], bossMode: 'auto' }] })
    ).toBeNull()
  })
})
