import './index.css'

import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import HuntingPip from './components/HuntingPip'
import AppErrorBoundary from './components/Common/AppErrorBoundary'
import TitleBar from './components/Common/TitleBar'
import { reportError } from './utils/errorReporting'
import {
  applyTheme,
  readStoredCardColors,
  readStoredCardStyle,
  readStoredCustomPalette,
  readStoredTheme
} from './utils/theme'
import {
  clearVirtualNowIso,
  getNow,
  getVirtualNowIso,
  setVirtualNowIso
} from './utils/resetTracker'

type DebugWindow = Window & {
  __setVirtualNow?: (iso: string) => Promise<string>
  __clearVirtualNow?: () => Promise<string>
  __getVirtualNow?: () => string | null
}

const debugWindow = window as DebugWindow

debugWindow.__setVirtualNow = async (iso: string): Promise<string> => {
  if (!(await setVirtualNowIso(iso))) {
    throw new Error('Invalid ISO datetime. Example: 2026-03-19T00:05:00+09:00')
  }
  return getNow().toISOString()
}
debugWindow.__clearVirtualNow = async (): Promise<string> => {
  await clearVirtualNowIso()
  return getNow().toISOString()
}
debugWindow.__getVirtualNow = (): string | null => {
  return getVirtualNowIso()
}

// 이미지 드래그 시작을 막고, 외부 파일·이미지를 창에 떨어뜨려 페이지가 이동되는 것도 막는다
document.addEventListener('dragstart', (event) => {
  if (event.target instanceof Element && event.target.closest('img, svg')) {
    event.preventDefault()
  }
})
document.addEventListener('dragover', (event) => event.preventDefault())
document.addEventListener('drop', (event) => event.preventDefault())

// 처리하지 않은 오류도 로그에 남기고 사용자에게 알린다 (화면 렌더링 오류는 AppErrorBoundary가 잡는다)
window.addEventListener('unhandledrejection', (event) => {
  reportError('unhandledrejection', event.reason)
})
window.addEventListener('error', (event) => {
  console.error('[window.onerror]', event.error ?? event.message)
})

// 첫 화면(시작 화면 포함)이 그려지기 전에 저장된 테마를 먼저 달아 테마 색 깜빡임을 막는다
applyTheme(readStoredTheme(), {
  customPalette: readStoredCustomPalette(),
  cardStyle: readStoredCardStyle(),
  cardColors: readStoredCardColors()
})

// 사냥 위젯 창은 같은 renderer를 ?view=hunting-pip 로 열며, 앱 초기화 없이 위젯 화면만 그린다
const isHuntingPip = new URLSearchParams(window.location.search).get('view') === 'hunting-pip'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {!isHuntingPip && <TitleBar />}
    <AppErrorBoundary shell={!isHuntingPip}>
      {isHuntingPip ? <HuntingPip /> : <App />}
    </AppErrorBoundary>
  </StrictMode>
)
