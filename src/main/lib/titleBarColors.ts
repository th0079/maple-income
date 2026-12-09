import { app, ipcMain, nativeTheme, type BrowserWindow } from 'electron'
import { readFileSync, renameSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { handleTrusted } from '../ipc/trustedIpc'
import { createLogger } from './logger'

/**
 * 메인 창 제목 표시줄. 창은 Windows 제목 표시줄을 숨기고(titleBarStyle: 'hidden') 화면이 맨 위 띠를 사이드바와 같은 색(L자 틀)으로 그리며,
 * 오른쪽 위 창 버튼(최소화·최대화·닫기) 영역만 titleBarOverlay로 같은 색을 칠한다.
 * 마지막으로 쓴 색을 userData에 저장해 다음 실행과 다시 불러오기(계정 전환)에서 창 바탕·시작 화면·창 버튼 색이 처음부터 테마와 맞게 한다
 */

const logger = createLogger('titleBarColors')

export interface TitleBarColors {
  /** 바탕색 (#rrggbb) */
  color: string
  /** 창 버튼 아이콘 색 (#rrggbb) */
  symbolColor: string
}

/** 창 버튼 영역 높이(DIP). 화면의 제목 표시줄 높이(index.css --title-bar-height)는 이 값을 env(titlebar-area-height)로 받아 쓴다
 *  (windowBounds.ts의 같은 이름 값은 저장한 창 위치가 화면 안에 보이는지 판정하는 기준이라 따로 둔다) */
export const TITLE_BAR_HEIGHT = 36

/** 저장된 색이 없을 때(최초 설치) 기본 다크 테마 L자 틀 색 (THEMES.dark surface/text) */
export const DEFAULT_TITLE_BAR_COLORS: TitleBarColors = {
  color: '#1e2939',
  symbolColor: '#f3f4f6'
}

const HEX_COLOR = /^#[0-9a-f]{6}$/i

/** 두 색이 모두 #rrggbb일 때만 받아 소문자로 맞춘다 (아니면 null) */
export function parseTitleBarColors(value: unknown): TitleBarColors | null {
  if (!value || typeof value !== 'object') return null
  const { color, symbolColor } = value as Record<string, unknown>
  if (typeof color !== 'string' || !HEX_COLOR.test(color)) return null
  if (typeof symbolColor !== 'string' || !HEX_COLOR.test(symbolColor)) return null
  return { color: color.toLowerCase(), symbolColor: symbolColor.toLowerCase() }
}

function linearChannel(channel: number): number {
  const normalized = channel / 255
  return normalized <= 0.04045 ? normalized / 12.92 : ((normalized + 0.055) / 1.055) ** 2.4
}

/**
 * 창 버튼 영역 바탕색에 대비가 큰 nativeTheme.themeSource('light' | 'dark')를 고른다.
 * Electron Windows titleBarOverlay(WinCaptionButton)는 최소화·최대화 호버 색을 ColorProvider(nativeTheme)의 전경색(검정/흰색)으로
 * 칠하므로, Windows가 다크 모드인데 앱이 밝은 테마(#ffffff)면 흰색 반투명 호버가 묻혀 보이지 않는다.
 * WCAG 상대 휘도 중점(0.1791) 기준으로 밝은 바탕에는 'light'(검정 호버), 어두운 바탕에는 'dark'(흰색 호버)를 맞춘다
 */
export function titleBarThemeSource(color: string): 'light' | 'dark' {
  const r = Number.parseInt(color.slice(1, 3), 16)
  const g = Number.parseInt(color.slice(3, 5), 16)
  const b = Number.parseInt(color.slice(5, 7), 16)
  const luminance =
    0.2126 * linearChannel(r) + 0.7152 * linearChannel(g) + 0.0722 * linearChannel(b)
  return luminance < 0.1791 ? 'dark' : 'light'
}

export function applyNativeThemeForTitleBar(color: string): void {
  const next = titleBarThemeSource(color)
  if (nativeTheme.themeSource !== next) {
    nativeTheme.themeSource = next
  }
}

function savedColorsPath(): string {
  return join(app.getPath('userData'), 'title-bar-colors.json')
}

export function readSavedTitleBarColors(filePath?: string): TitleBarColors {
  try {
    const targetPath = filePath ?? savedColorsPath()
    return (
      parseTitleBarColors(JSON.parse(readFileSync(targetPath, 'utf8'))) ?? DEFAULT_TITLE_BAR_COLORS
    )
  } catch {
    return DEFAULT_TITLE_BAR_COLORS
  }
}

export function saveTitleBarColors(colors: TitleBarColors, filePath?: string): void {
  try {
    const targetPath = filePath ?? savedColorsPath()
    writeFileSync(`${targetPath}.tmp`, JSON.stringify(colors), 'utf8')
    renameSync(`${targetPath}.tmp`, targetPath)
  } catch (error) {
    logger.warn('제목 표시줄 색을 저장하지 못했습니다:', error)
  }
}

/**
 * 메인 창 화면이 알려 준 색으로 nativeTheme·창 버튼 영역·창 바탕색을 맞추고 다음 실행을 위해 저장한다
 * (app:set-title-bar-colors, 이 창에서 온 요청만)
 */
export function bindTitleBarColors(
  window: BrowserWindow,
  initialColors: TitleBarColors = DEFAULT_TITLE_BAR_COLORS,
  filePath?: string
): void {
  let savedColors = initialColors

  const apply = (colors: TitleBarColors): void => {
    if (window.isDestroyed()) return
    applyNativeThemeForTitleBar(colors.color)
    window.setBackgroundColor(colors.color)
    try {
      window.setTitleBarOverlay(colors)
    } catch (error) {
      logger.warn('제목 표시줄 색을 바꾸지 못했습니다:', error)
    }
    if (colors.color !== savedColors.color || colors.symbolColor !== savedColors.symbolColor) {
      savedColors = colors
      saveTitleBarColors(colors, filePath)
    }
  }

  ipcMain.removeHandler('app:set-title-bar-colors')
  handleTrusted('app:set-title-bar-colors', (event, value: unknown) => {
    if (window.isDestroyed() || event.sender !== window.webContents) return
    const colors = parseTitleBarColors(value)
    if (colors) apply(colors)
  })
}
