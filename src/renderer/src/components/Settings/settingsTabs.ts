import type React from 'react'
import {
  Bell,
  BookOpenText,
  FlaskConical,
  Info,
  ListChecks,
  Palette,
  PawPrint,
  Target,
  Trophy,
  User
} from 'lucide-react'

export type SettingsTabId =
  | 'account'
  | 'goal'
  | 'display'
  | 'notification'
  | 'pet'
  | 'quest'
  | 'achievement'
  | 'manual'
  | 'info'
  | 'test'

/** 설정 항목 탭. 테스트 탭은 개발 모드에서만 보인다 (통합 검색도 이 목록을 쓴다) */
export const SETTINGS_TABS: {
  id: SettingsTabId
  label: string
  icon: React.ComponentType<{ size?: number; className?: string }>
  iconClassName: string
}[] = [
  { id: 'account', label: '계정', icon: User, iconClassName: 'text-cyan-500' },
  { id: 'pet', label: '출석·펫', icon: PawPrint, iconClassName: 'text-pink-500' },
  { id: 'quest', label: '퀘스트', icon: ListChecks, iconClassName: 'text-emerald-500' },
  { id: 'achievement', label: '업적', icon: Trophy, iconClassName: 'text-amber-500' },
  { id: 'goal', label: '목표 자산', icon: Target, iconClassName: 'text-purple-500' },
  { id: 'display', label: '화면', icon: Palette, iconClassName: 'text-blue-500' },
  { id: 'notification', label: '알림', icon: Bell, iconClassName: 'text-orange-500' },
  { id: 'manual', label: '사용설명서', icon: BookOpenText, iconClassName: 'text-indigo-500' },
  { id: 'info', label: '정보', icon: Info, iconClassName: 'text-sky-500' },
  ...(import.meta.env.DEV
    ? [
        {
          id: 'test' as const,
          label: '테스트',
          icon: FlaskConical,
          iconClassName: 'text-amber-500'
        }
      ]
    : [])
]
