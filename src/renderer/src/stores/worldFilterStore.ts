import { create } from 'zustand'
import { ALL_WORLDS } from '../utils/worldScope'

// 이 기기에서 마지막으로 고른 월드 보기 (기기마다 다를 수 있는 보기 설정이라 앱 데이터에 저장하지 않는다)
const WORLD_FILTER_KEY = 'worldFilter'

function readWorldFilter(): string {
  try {
    return localStorage.getItem(WORLD_FILTER_KEY) ?? ALL_WORLDS
  } catch {
    return ALL_WORLDS
  }
}

interface WorldFilterState {
  /** 고른 월드 (ALL_WORLDS = 전체). 지금 캐릭터에도 기록에도 없는 월드면 화면은 전체로 본다 (useWorldScope) */
  world: string
  setWorld: (world: string) => void
}

export const useWorldFilterStore = create<WorldFilterState>((set) => ({
  world: readWorldFilter(),
  setWorld: (world) => {
    set({ world })
    try {
      localStorage.setItem(WORLD_FILTER_KEY, world)
    } catch {
      // 저장하지 못해도 이번 실행 동안은 고른 월드로 본다
    }
  }
}))
