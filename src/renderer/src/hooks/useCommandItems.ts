import { useMemo } from 'react'
import { MonitorPlay, Palette, RefreshCw, UserRound } from 'lucide-react'
import type { CommandItem } from '../components/Common/CommandBar'
import { formatRefreshFailureMessage } from '../components/Dashboard/refreshMessage'
import { SETTINGS_TABS, type SettingsTabId } from '../components/Settings/settingsTabs'
import { pipApi } from '../services/bridge'
import { useCharacterStore } from '../stores/characterStore'
import { useNoticeStore, notifySuccess } from '../stores/noticeStore'
import { reportQuestAction } from '../stores/progressStore'
import { useSettingsStore } from '../stores/settingsStore'
import { reportError } from '../utils/errorReporting'
import { userErrorMessage } from '../utils/ipcErrorMessage'

/** 캐릭터 이름으로 바로 여는 화면 */
export type CharacterCommandPage = 'spec' | 'equipment' | 'character-history'

const CHARACTER_PAGES: { page: CharacterCommandPage; label: string }[] = [
  { page: 'spec', label: '캐릭터 스펙' },
  { page: 'equipment', label: '장비 확인' },
  { page: 'character-history', label: '캐릭터 히스토리' }
]

/** 설정 탭을 그 탭 이름 말고 안의 항목 이름으로도 찾게 한다 */
const SETTINGS_KEYWORDS: Partial<Record<SettingsTabId, readonly string[]>> = {
  account: ['API 키', '백업', '자동 백업', '로그인', '프로필'],
  pet: ['출석', '펫'],
  goal: ['목표', '메소 시세'],
  display: ['테마', '글꼴', '다크 모드', '카드 색'],
  notification: [
    '보스 파티',
    '썬데이 메이플',
    '백그라운드 실행',
    '트레이',
    '시작 프로그램',
    '자동 갱신',
    '보스 처치 확인'
  ],
  manual: ['도움말'],
  info: ['버전', '업데이트']
}

/**
 * 통합 검색(Ctrl+K) 항목: 화면(pages, App이 만든다) · 캐릭터(스펙·장비·히스토리) · 설정 탭 · 동작
 */
export function useCommandItems({
  pages,
  openSettingsTab,
  openCharacter
}: {
  pages: readonly CommandItem[]
  openSettingsTab: (tab: SettingsTabId) => void
  openCharacter: (page: CharacterCommandPage, characterId: string) => void
}): CommandItem[] {
  const characters = useCharacterStore((state) => state.characters)
  const hasApiKey = useSettingsStore((state) => state.hasApiKey)

  return useMemo(() => {
    const characterItems: CommandItem[] = characters.flatMap((character) =>
      CHARACTER_PAGES.map(({ page, label }) => ({
        id: `character:${character.id}:${page}`,
        group: '캐릭터' as const,
        label: character.name,
        hint: label,
        searchOnly: true,
        icon: UserRound,
        run: () => openCharacter(page, character.id)
      }))
    )

    const settingsItems: CommandItem[] = SETTINGS_TABS.map((tab) => ({
      id: `settings:${tab.id}`,
      group: '설정' as const,
      label: tab.label,
      keywords: SETTINGS_KEYWORDS[tab.id],
      icon: tab.icon,
      run: () => openSettingsTab(tab.id)
    }))

    const actionItems: CommandItem[] = [
      {
        id: 'action:hunting-widget',
        group: '동작',
        label: '사냥 위젯 열기',
        keywords: ['타이머', '스톱워치'],
        icon: MonitorPlay,
        run: () => {
          pipApi
            .openHuntingPip()
            .catch((error: unknown) =>
              reportError('사냥 위젯 열기', error, '사냥 위젯을 열지 못했습니다.')
            )
        }
      },
      {
        id: 'action:theme',
        group: '동작',
        label: '테마 바꾸기',
        keywords: ['다크 모드', '색'],
        icon: Palette,
        run: () => openSettingsTab('display')
      }
    ]
    if (hasApiKey && characters.length > 0) {
      actionItems.push({
        id: 'action:refresh-characters',
        group: '동작',
        label: '캐릭터 정보 새로고침',
        keywords: ['갱신', '동기화'],
        icon: RefreshCw,
        run: () => void refreshCharacters()
      })
    }

    return [...pages, ...characterItems, ...settingsItems, ...actionItems]
  }, [pages, characters, hasApiKey, openSettingsTab, openCharacter])
}

/** 대시보드 새로고침과 같이 캐릭터 정보·스케줄러를 갱신하고, 결과를 오른쪽 아래 알림으로 알린다 */
async function refreshCharacters(): Promise<void> {
  const store = useCharacterStore.getState()
  if (store.isRefreshingCharacters) return
  try {
    const message = formatRefreshFailureMessage(await store.refreshCharacters())
    if (message) useNoticeStore.getState().pushNotice(message)
    else notifySuccess('캐릭터 정보를 새로고침했습니다.')
    reportQuestAction('refresh')
  } catch (error) {
    console.error('[CommandBar] 캐릭터 새로고침 실패:', error)
    useNoticeStore
      .getState()
      .pushNotice(userErrorMessage(error, '캐릭터를 새로고침하지 못했습니다.'))
  }
}
