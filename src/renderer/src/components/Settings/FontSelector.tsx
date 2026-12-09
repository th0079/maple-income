import React, { useEffect, useMemo, useState } from 'react'
import { Check, RotateCcw, Search } from 'lucide-react'
import { Button, DESKTOP_CONTROL, FONT_SIZE, RADIUS, TRANSITION, cx } from '../../design-system'
import {
  FONT_NAME_MAX_LENGTH,
  createCanvasMeasurer,
  fontFamilyCss,
  isFontInstalled,
  koreanFontName,
  sanitizeFontFamily,
  supportsHangul,
  uniqueFontFamilies
} from '../../utils/font'

interface FontSelectorProps {
  /** 지금 쓰는 글꼴 이름 (null이면 앱 기본 글꼴) */
  value: string | null
  onChange: (font: string | null) => void
}

/** Local Font Access API (Chromium) — lib.dom에 아직 없어 필요한 부분만 적는다 */
type LocalFontWindow = Window & {
  queryLocalFonts?: () => Promise<ReadonlyArray<{ family: string }>>
}

interface InstalledFont {
  family: string
  koreanName: string | null
  /** 한글 글자가 있는지 (잴 수 없으면 true) */
  hangul: boolean
}

type LoadState =
  | { status: 'loading' }
  | { status: 'ready'; fonts: InstalledFont[] }
  /** 목록을 받을 수 없는 환경 — 이름을 직접 넣는다 */
  | { status: 'unavailable' }

const SAMPLE_TEXT = '가나다 Aa 123'

/** 이 PC에 설치된 글꼴 목록을 받는다 (Electron은 클릭 없이도 허용한다). 받지 못하면 null */
async function loadInstalledFonts(): Promise<InstalledFont[] | null> {
  const fontWindow = window as LocalFontWindow
  if (typeof fontWindow.queryLocalFonts !== 'function') return null
  // window에서 떼어 부르면 Illegal invocation이 나므로 window의 메서드로 부른다
  const families = uniqueFontFamilies(await fontWindow.queryLocalFonts())
  if (families.length === 0) return null
  const measure = createCanvasMeasurer()
  return families.map((family) => ({
    family,
    koreanName: koreanFontName(family),
    hangul: !measure || supportsHangul(family, measure)
  }))
}

/** 설정 > 글꼴: 이 PC에 설치된 글꼴을 검색해 골라 바로 적용하거나 기본 글꼴로 되돌린다 */
export default function FontSelector({ value, onChange }: FontSelectorProps): React.JSX.Element {
  const [loadState, setLoadState] = useState<LoadState>({ status: 'loading' })
  const [query, setQuery] = useState('')
  const [hangulOnly, setHangulOnly] = useState(true)

  useEffect(() => {
    let cancelled = false
    loadInstalledFonts()
      .catch(() => null)
      .then((fonts) => {
        if (cancelled) return
        setLoadState(fonts ? { status: 'ready', fonts } : { status: 'unavailable' })
      })
    return () => {
      cancelled = true
    }
  }, [])

  const visibleFonts = useMemo(() => {
    if (loadState.status !== 'ready') return []
    const keyword = query.trim().toLocaleLowerCase()
    return loadState.fonts.filter(
      (font) =>
        (!hangulOnly || font.hangul) &&
        (!keyword ||
          font.family.toLocaleLowerCase().includes(keyword) ||
          (font.koreanName?.includes(keyword) ?? false))
    )
  }, [loadState, query, hangulOnly])

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between gap-2">
        <span
          className={cx(FONT_SIZE['12px'], 'min-w-0 truncate text-gray-500 dark:text-gray-400')}
        >
          사용 중:{' '}
          <span className="font-semibold text-blue-600 dark:text-blue-400">
            {value ?? '메이플스토리체 (기본)'}
          </span>
        </span>
        <div className="flex shrink-0 items-center gap-3">
          {loadState.status === 'ready' && (
            <label
              className={cx(
                FONT_SIZE['11px'],
                'flex cursor-pointer items-center gap-1.5 text-gray-500 dark:text-gray-400',
                DESKTOP_CONTROL
              )}
            >
              <input
                type="checkbox"
                checked={hangulOnly}
                onChange={(e) => setHangulOnly(e.target.checked)}
                className="accent-blue-600"
              />
              한글 글꼴만
            </label>
          )}
          <Button
            variant="ghost"
            size="xs"
            weight="normal"
            icon={RotateCcw}
            iconSize={12}
            disabled={value === null}
            title="앱 기본 글꼴로 되돌립니다"
            onClick={() => onChange(null)}
          >
            기본 글꼴로
          </Button>
        </div>
      </div>

      {loadState.status === 'loading' && (
        <p className={cx(FONT_SIZE['12px'], 'py-6 text-center text-gray-400')}>
          설치된 글꼴을 불러오는 중...
        </p>
      )}

      {loadState.status === 'unavailable' && <ManualFontInput value={value} onChange={onChange} />}

      {loadState.status === 'ready' && (
        <>
          <div className="relative">
            <Search
              size={14}
              className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-gray-400"
            />
            <input
              type="search"
              aria-label="설치된 글꼴 검색"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="글꼴 이름 검색 (예: 나눔, Gothic)"
              className={cx(
                'w-full border border-gray-200 bg-white py-1.5 pl-8 pr-3 text-sm text-gray-800 focus:border-blue-500 focus:outline-none dark:border-gray-600 dark:bg-gray-800 dark:text-gray-100',
                RADIUS.control
              )}
            />
          </div>
          <div
            role="group"
            aria-label="설치된 글꼴"
            className={cx(
              'max-h-72 overflow-y-auto border border-gray-100 p-1 dark:border-gray-700/60',
              RADIUS.control
            )}
          >
            {visibleFonts.length === 0 ? (
              <p className={cx(FONT_SIZE['12px'], 'py-6 text-center text-gray-400')}>
                {query.trim() ? '검색한 글꼴이 없습니다.' : '표시할 글꼴이 없습니다.'}
              </p>
            ) : (
              visibleFonts.map((font) => {
                const selected = font.family === value
                return (
                  <button
                    key={font.family}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => onChange(font.family)}
                    className={cx(
                      'flex w-full items-center gap-3 px-2.5 py-1.5 text-left',
                      RADIUS.control,
                      DESKTOP_CONTROL,
                      TRANSITION,
                      selected
                        ? 'bg-blue-50 text-blue-700 dark:bg-blue-500/10 dark:text-blue-300'
                        : 'text-gray-700 hover:bg-gray-50 dark:text-gray-200 dark:hover:bg-gray-800'
                    )}
                  >
                    {/* 이름은 앱 글꼴로 — 기호 글꼴(Wingdings 등)도 이름은 읽을 수 있게 한다 */}
                    <span className="w-48 shrink-0 truncate">
                      <span className={cx(FONT_SIZE['12px'], 'font-semibold')}>{font.family}</span>
                      {font.koreanName && (
                        <span
                          className={cx(
                            FONT_SIZE['11px'],
                            'ml-1.5 text-gray-400 dark:text-gray-500'
                          )}
                        >
                          {font.koreanName}
                        </span>
                      )}
                    </span>
                    <span
                      style={{ fontFamily: fontFamilyCss(font.family) ?? undefined }}
                      className="min-w-0 flex-1 truncate text-sm"
                    >
                      {SAMPLE_TEXT}
                    </span>
                    {selected && (
                      <Check size={13} className="shrink-0 text-blue-600 dark:text-blue-400" />
                    )}
                  </button>
                )
              })
            )}
          </div>
          <p className={cx(FONT_SIZE['11px'], 'text-gray-400 dark:text-gray-500')}>
            {visibleFonts.length}개 글꼴 · 누르면 바로 적용됩니다
          </p>
        </>
      )}
    </div>
  )
}

/** 설치된 글꼴 목록을 받을 수 없을 때 — 글꼴 이름을 넣고 설치 여부를 확인해 적용한다 */
function ManualFontInput({ value, onChange }: FontSelectorProps): React.JSX.Element {
  const [input, setInput] = useState(value ?? '')
  const [error, setError] = useState('')
  const name = sanitizeFontFamily(input)

  function apply(): void {
    if (!name) {
      setError('글꼴 이름을 입력해 주세요.')
      return
    }
    const measure = createCanvasMeasurer()
    if (measure && !isFontInstalled(name, measure)) {
      setError(`'${name}' 글꼴을 이 PC에서 찾지 못했습니다. 설치된 글꼴 이름을 확인해 주세요.`)
      return
    }
    setError('')
    setInput(name)
    onChange(name)
  }

  return (
    <>
      <p className={cx(FONT_SIZE['11px'], 'text-gray-500 dark:text-gray-400')}>
        설치된 글꼴 목록을 불러오지 못했습니다. 글꼴 이름을 직접 입력해 주세요.
      </p>
      <div className="flex items-center gap-2">
        <input
          type="text"
          aria-label="글꼴 이름"
          value={input}
          maxLength={FONT_NAME_MAX_LENGTH}
          placeholder="설치된 글꼴 이름 (예: NanumBarunGothic)"
          onChange={(e) => {
            setInput(e.target.value)
            setError('')
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') apply()
          }}
          className={cx(
            'min-w-0 flex-1 border bg-white px-3 py-1.5 text-sm text-gray-800 focus:border-blue-500 focus:outline-none dark:bg-gray-800 dark:text-gray-100',
            RADIUS.control,
            error ? 'border-red-400 dark:border-red-500' : 'border-gray-200 dark:border-gray-600'
          )}
        />
        <Button size="md" icon={Check} iconSize={13} disabled={name === value} onClick={apply}>
          적용
        </Button>
      </div>
      {error && <p className={cx(FONT_SIZE['11px'], 'text-red-500 dark:text-red-400')}>{error}</p>}
    </>
  )
}
