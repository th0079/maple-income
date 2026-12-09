import type { Character } from '@shared/types'
import { QUEST_ACTIONS, type QuestAction } from '@shared/quests'
import { BOSS_MAP } from './bossData'
import type { CharacterHomework } from './homework'
import { getEntryClearState, getNow } from './resetTracker'

/**
 * 캐릭터 목록이 바뀌며 새로 클리어한 보스가 생겼는지 (일일 퀘스트 '보스 클리어 체크').
 * 이전에도 있던 캐릭터의 같은 보스가 클리어 전에서 클리어로 바뀐 경우만 센다 —
 * 불러오기·계정 전환(이전에 없던 캐릭터)이나 잠금·초기화로는 채워지지 않는다
 */
export function hasNewBossClear(
  previous: readonly Character[],
  next: readonly Character[]
): boolean {
  if (previous === next || previous.length === 0) return false
  const previousById = new Map(previous.map((character) => [character.id, character]))
  return next.some((character) => {
    const before = previousById.get(character.id)
    if (!before || before.bosses === character.bosses) return false
    const wasCleared = new Map(
      before.bosses.map((entry) => [entry.bossKey, entry.clearState === 'cleared'])
    )
    return character.bosses.some(
      (entry) => entry.clearState === 'cleared' && wasCleared.get(entry.bossKey) === false
    )
  })
}

/**
 * 캐릭터의 주간 보스 클리어 수와 전체 수 — 대시보드 주간 진행과 같은 기준(주간·시즌 보스, 클리어 상태가 cleared)
 */
export function weeklyBossProgress(character: Pick<Character, 'bosses'>): {
  cleared: number
  total: number
} {
  let cleared = 0
  let total = 0
  for (const entry of character.bosses) {
    const resetType = BOSS_MAP.get(entry.bossKey)?.resetType
    if (resetType !== 'weekly' && resetType !== 'seasonal') continue
    total += 1
    if (entry.clearState === 'cleared') cleared += 1
  }
  return { cleared, total }
}

function isWeeklyAllCleared(character: Pick<Character, 'bosses'>): boolean {
  const { cleared, total } = weeklyBossProgress(character)
  return total > 0 && cleared === total
}

/**
 * 캐릭터 목록이 바뀌며 어떤 캐릭터가 주간 보스를 모두 클리어하게 되었는지 (주간 퀘스트 '주간 보스 전부 클리어').
 * 이전에도 있던 캐릭터가 '전부 클리어 아님'에서 '전부 클리어'로 바뀐 경우만 센다 —
 * 불러오기·계정 전환(이전에 없던 캐릭터)으로는 채워지지 않는다
 */
export function hasNewWeeklyFullClear(
  previous: readonly Character[],
  next: readonly Character[]
): boolean {
  if (previous === next || previous.length === 0) return false
  const previousById = new Map(previous.map((character) => [character.id, character]))
  return next.some((character) => {
    const before = previousById.get(character.id)
    if (!before || before.bosses === character.bosses) return false
    return isWeeklyAllCleared(character) && !isWeeklyAllCleared(before)
  })
}

/**
 * 지금 더 클리어할 보스가 남지 않았는지 (일일 퀘스트 '보스 클리어 체크'를 자동으로 채운다 — 주간 보스를 이미 다 깨서
 * 새로 클리어할 보스가 없는 날에도 받을 수 있게). 보스가 하나라도 있고 모든 보스가 지금 주기에 클리어·잠금이어야 한다.
 * 저장된 상태가 아니라 시간 기준으로 다시 판정한다 (앱을 켜자마자 어제의 일간 클리어가 남아 있어도 잘못 채우지 않게)
 */
export function hasNoBossLeftToClear(
  characters: readonly Pick<Character, 'bosses'>[],
  now: Date = getNow()
): boolean {
  let any = false
  for (const character of characters) {
    for (const entry of character.bosses) {
      const template = BOSS_MAP.get(entry.bossKey)
      if (!template) continue
      any = true
      if (getEntryClearState(entry, template.resetType, now) === 'pending') return false
    }
  }
  return any
}

/**
 * 스케줄러 컨텐츠 응답(게임 플레이)으로 채우는 퀘스트 행동 — 캐릭터들의 오늘 응답 중 한 캐릭터라도 해낸 것.
 * 일일은 오늘, 주간은 이번 주 기록이 오고, 초기화 뒤 아직 접속하지 않아 기억으로 채운 칸은 미완료라 세지 않는다
 */
export function homeworkQuestActions(homework: readonly CharacterHomework[]): QuestAction[] {
  const actions = new Set<QuestAction>()
  for (const item of homework.flatMap((entry) => [...entry.daily, ...entry.weekly])) {
    const done = item.status === 'done'
    if (item.group === '일일 퀘스트' && done) actions.add('arcaneDaily')
    else if (item.name === '몬스터파크' && item.nowCount > 0) actions.add('monsterPark')
    else if (item.group === '에픽 던전' && done) actions.add('epicDungeon')
    else if (item.isScore && item.nowCount > 0) actions.add('guildContents')
    else if (item.name === '무릉도장' && done) actions.add('mulung')
  }
  return QUEST_ACTIONS.filter((action) => actions.has(action))
}
