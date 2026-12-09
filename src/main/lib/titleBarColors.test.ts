import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const state = vi.hoisted(() => ({
  handlers: new Map<string, (event: unknown, ...args: unknown[]) => unknown>(),
  removed: [] as string[],
  warn: vi.fn(),
  themeSource: 'system' as 'system' | 'light' | 'dark',
  userData: ''
}))

vi.mock('electron', () => ({
  app: { getPath: () => state.userData },
  ipcMain: { removeHandler: (channel: string) => state.removed.push(channel) },
  nativeTheme: {
    get themeSource() {
      return state.themeSource
    },
    set themeSource(value: 'system' | 'light' | 'dark') {
      state.themeSource = value
    }
  }
}))
vi.mock('../ipc/trustedIpc', () => ({
  handleTrusted: (channel: string, listener: (event: unknown, ...args: unknown[]) => unknown) =>
    state.handlers.set(channel, listener)
}))
vi.mock('./logger', () => ({
  createLogger: () => ({ info: vi.fn(), warn: state.warn, error: vi.fn() })
}))

import type { BrowserWindow } from 'electron'
import {
  applyNativeThemeForTitleBar,
  bindTitleBarColors,
  DEFAULT_TITLE_BAR_COLORS,
  parseTitleBarColors,
  readSavedTitleBarColors,
  saveTitleBarColors,
  titleBarThemeSource
} from './titleBarColors'

describe('parseTitleBarColors', () => {
  it('두 색이 모두 #rrggbb면 소문자로 받는다', () => {
    expect(parseTitleBarColors({ color: '#FFFFFF', symbolColor: '#1F2937' })).toEqual({
      color: '#ffffff',
      symbolColor: '#1f2937'
    })
  })

  it('하나라도 #rrggbb가 아니면 버린다', () => {
    expect(parseTitleBarColors({ color: '#fff', symbolColor: '#000000' })).toBeNull()
    expect(parseTitleBarColors({ color: '#ffffff', symbolColor: 'red' })).toBeNull()
    expect(parseTitleBarColors({ color: 'oklch(0.5 0.1 200)', symbolColor: '#000000' })).toBeNull()
    expect(parseTitleBarColors({ color: '#ffffff' })).toBeNull()
    expect(parseTitleBarColors(null)).toBeNull()
    expect(parseTitleBarColors('#ffffff')).toBeNull()
  })
})

describe('titleBarThemeSource', () => {
  it('밝은 바탕은 light, 어두운 바탕은 dark를 돌려준다', () => {
    expect(titleBarThemeSource('#ffffff')).toBe('light')
    expect(titleBarThemeSource('#f9fafb')).toBe('light')
    expect(titleBarThemeSource('#1e2939')).toBe('dark')
    expect(titleBarThemeSource('#0d1c42')).toBe('dark')
    // WCAG 상대 휘도 중점(0.1791) 경계
    expect(titleBarThemeSource('#767676')).toBe('light')
    expect(titleBarThemeSource('#757575')).toBe('dark')
  })

  it('applyNativeThemeForTitleBar가 nativeTheme.themeSource를 맞춘다', () => {
    state.themeSource = 'system'
    applyNativeThemeForTitleBar('#ffffff')
    expect(state.themeSource).toBe('light')
    applyNativeThemeForTitleBar('#1e2939')
    expect(state.themeSource).toBe('dark')
  })
})

describe('readSavedTitleBarColors / saveTitleBarColors', () => {
  let tempDir = ''

  beforeEach(() => {
    tempDir = mkdtempSync(join(tmpdir(), 'titlebar-colors-'))
    state.warn.mockClear()
  })

  afterEach(() => {
    rmSync(tempDir, { recursive: true, force: true })
  })

  it('저장 파일이 없거나 깨졌으면 기본 다크 테마 색을 돌려준다', () => {
    const filePath = join(tempDir, 'title-bar-colors.json')
    expect(readSavedTitleBarColors(filePath)).toEqual(DEFAULT_TITLE_BAR_COLORS)

    writeFileSync(filePath, '{invalid json', 'utf8')
    expect(readSavedTitleBarColors(filePath)).toEqual(DEFAULT_TITLE_BAR_COLORS)

    writeFileSync(filePath, JSON.stringify({ color: 'white', symbolColor: '#000000' }), 'utf8')
    expect(readSavedTitleBarColors(filePath)).toEqual(DEFAULT_TITLE_BAR_COLORS)
  })

  it('저장한 색을 다시 읽는다', () => {
    const filePath = join(tempDir, 'title-bar-colors.json')
    saveTitleBarColors({ color: '#ffffff', symbolColor: '#101828' }, filePath)
    expect(readSavedTitleBarColors(filePath)).toEqual({
      color: '#ffffff',
      symbolColor: '#101828'
    })
  })
})

describe('bindTitleBarColors', () => {
  const webContents = {}
  const setTitleBarOverlay = vi.fn()
  const setBackgroundColor = vi.fn()
  let destroyed = false
  let tempDir = ''
  let filePath = ''
  const window = {
    webContents,
    isDestroyed: () => destroyed,
    setTitleBarOverlay,
    setBackgroundColor
  } as unknown as BrowserWindow
  const send = (sender: unknown, value: unknown): unknown =>
    state.handlers.get('app:set-title-bar-colors')?.({ sender }, value)

  beforeEach(() => {
    tempDir = mkdtempSync(join(tmpdir(), 'titlebar-bind-'))
    filePath = join(tempDir, 'title-bar-colors.json')
    state.userData = tempDir
    state.handlers.clear()
    state.removed.length = 0
    state.warn.mockClear()
    state.themeSource = 'system'
    setTitleBarOverlay.mockReset()
    setBackgroundColor.mockReset()
    destroyed = false
    bindTitleBarColors(window, DEFAULT_TITLE_BAR_COLORS, filePath)
  })

  afterEach(() => {
    rmSync(tempDir, { recursive: true, force: true })
  })

  it('이전 핸들러를 지우고 다시 등록한다', () => {
    expect(state.removed).toEqual(['app:set-title-bar-colors'])
    expect(state.handlers.has('app:set-title-bar-colors')).toBe(true)
  })

  it('이 창에서 온 올바른 색만 칠하고 nativeTheme·창 바탕·파일을 맞춘다', () => {
    send(webContents, { color: '#FFFFFF', symbolColor: '#374151' })
    expect(state.themeSource).toBe('light')
    expect(setBackgroundColor).toHaveBeenCalledWith('#ffffff')
    expect(setTitleBarOverlay).toHaveBeenCalledWith({ color: '#ffffff', symbolColor: '#374151' })
    expect(JSON.parse(readFileSync(filePath, 'utf8'))).toEqual({
      color: '#ffffff',
      symbolColor: '#374151'
    })

    setTitleBarOverlay.mockClear()
    setBackgroundColor.mockClear()
    send({}, { color: '#0d1c42', symbolColor: '#fcf1d0' })
    send(webContents, { color: 'white', symbolColor: '#374151' })
    expect(setTitleBarOverlay).not.toHaveBeenCalled()
    expect(setBackgroundColor).not.toHaveBeenCalled()
    expect(state.themeSource).toBe('light')
  })

  it('창이 닫혔으면 칠하지 않는다', () => {
    destroyed = true
    send(webContents, { color: '#ffffff', symbolColor: '#374151' })
    expect(setTitleBarOverlay).not.toHaveBeenCalled()
    expect(setBackgroundColor).not.toHaveBeenCalled()
  })

  it('칠하지 못해도 오류를 던지지 않고 로그만 남기며 바탕색과 nativeTheme은 맞춘다', () => {
    setTitleBarOverlay.mockImplementation(() => {
      throw new Error('not enabled')
    })
    expect(() => send(webContents, { color: '#ffffff', symbolColor: '#374151' })).not.toThrow()
    expect(state.themeSource).toBe('light')
    expect(setBackgroundColor).toHaveBeenCalledWith('#ffffff')
    expect(state.warn).toHaveBeenCalledTimes(1)
  })
})
