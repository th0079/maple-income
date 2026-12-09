import { describe, expect, it } from 'vitest'
import {
  DEFAULT_FONT_FAMILY_CSS,
  FONT_NAME_MAX_LENGTH,
  FONT_STORAGE_KEY,
  applyFont,
  fontFamilyCss,
  isFontInstalled,
  koreanFontName,
  readStoredFont,
  sanitizeFontFamily,
  SHARE_IMAGE_DEFAULT_FONT,
  shareImageFontFamily,
  storeFont,
  supportsHangul,
  uniqueFontFamilies,
  type TextMeasurer
} from './font'

function memoryStorage(initial: Record<string, string> = {}): Storage {
  const values = new Map(Object.entries(initial))
  return {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => void values.set(key, String(value)),
    removeItem: (key) => void values.delete(key),
    clear: () => values.clear(),
    key: (index) => [...values.keys()][index] ?? null,
    get length() {
      return values.size
    }
  }
}

const throwingStorage = {
  getItem: () => {
    throw new Error('blocked')
  },
  setItem: () => {
    throw new Error('blocked')
  },
  removeItem: () => {
    throw new Error('blocked')
  }
}

function fakeRoot(): Pick<HTMLElement, 'style'> & { properties: Map<string, string> } {
  const properties = new Map<string, string>()
  return {
    properties,
    style: {
      setProperty: (name: string, value: string) => void properties.set(name, value),
      removeProperty: (name: string) => {
        const previous = properties.get(name) ?? ''
        properties.delete(name)
        return previous
      }
    } as unknown as CSSStyleDeclaration
  }
}

/** installed에 든 글꼴만 기본 글꼴과 다른 너비로 그려지는 가짜 측정기 */
function fakeMeasurer(installed: string[]): TextMeasurer {
  return (font) => {
    const match = font.match(/^72px "(.+)", (\S+)$/)
    if (match && installed.includes(match[1])) return 500
    const base = match ? match[2] : font.replace('72px ', '')
    return base === 'monospace' ? 400 : base === 'serif' ? 350 : 360
  }
}

describe('font storage', () => {
  it('defaults to the app font when nothing is stored', () => {
    expect(readStoredFont(memoryStorage())).toBeNull()
  })

  it('round-trips a font name and clears it for the default', () => {
    const storage = memoryStorage()
    storeFont('Malgun Gothic', storage)
    expect(storage.getItem(FONT_STORAGE_KEY)).toBe('Malgun Gothic')
    expect(readStoredFont(storage)).toBe('Malgun Gothic')
    storeFont(null, storage)
    expect(storage.getItem(FONT_STORAGE_KEY)).toBeNull()
    expect(readStoredFont(storage)).toBeNull()
  })

  it('treats values that are not a clean font name as the default', () => {
    for (const raw of ['', ' ";', ' D2Coding', 'D2"Coding', '{"id":"malgun","customFamily":""}']) {
      expect(readStoredFont(memoryStorage({ [FONT_STORAGE_KEY]: raw }))).toBeNull()
    }
    const storage = memoryStorage({ [FONT_STORAGE_KEY]: 'Gulim' })
    storeFont(' ";', storage)
    expect(storage.getItem(FONT_STORAGE_KEY)).toBeNull()
  })

  it('ignores storage errors', () => {
    expect(readStoredFont(throwingStorage)).toBeNull()
    expect(() => storeFont('Gulim', throwingStorage)).not.toThrow()
    expect(() => storeFont(null, throwingStorage)).not.toThrow()
  })
})

describe('sanitizeFontFamily', () => {
  it('removes characters that would break the font-family value', () => {
    expect(sanitizeFontFamily(`  Nanum"; color: red; }\\  Gothic `)).toBe('Nanum color: red Gothic')
    expect(sanitizeFontFamily("'D2Coding'\n")).toBe('D2Coding')
  })

  it('limits the length', () => {
    expect(sanitizeFontFamily('a'.repeat(200))).toHaveLength(FONT_NAME_MAX_LENGTH)
  })
})

describe('font-family css', () => {
  it('uses the app default without a name', () => {
    expect(fontFamilyCss(null)).toBeNull()
    expect(fontFamilyCss(' ";')).toBeNull()
  })

  it('quotes the sanitized name and keeps the default stack as fallback', () => {
    expect(fontFamilyCss('Malgun Gothic')).toBe(`"Malgun Gothic", ${DEFAULT_FONT_FAMILY_CSS}`)
    expect(fontFamilyCss('D2"Coding')).toBe(`"D2Coding", ${DEFAULT_FONT_FAMILY_CSS}`)
  })
})

describe('applyFont', () => {
  it('sets and clears the inline font-family on <html>', () => {
    const root = fakeRoot()
    applyFont('Malgun Gothic', root)
    expect(root.properties.get('font-family')).toBe(`"Malgun Gothic", ${DEFAULT_FONT_FAMILY_CSS}`)
    applyFont('D2Coding', root)
    expect(root.properties.get('font-family')).toBe(`"D2Coding", ${DEFAULT_FONT_FAMILY_CSS}`)
    applyFont(null, root)
    expect(root.properties.has('font-family')).toBe(false)
  })
})

describe('isFontInstalled', () => {
  it('detects fonts whose width differs from the fallback', () => {
    const measure = fakeMeasurer(['Malgun Gothic'])
    expect(isFontInstalled('Malgun Gothic', measure)).toBe(true)
    expect(isFontInstalled('NanumGothic', measure)).toBe(false)
    expect(isFontInstalled(' "; ', measure)).toBe(false)
  })
})

describe('supportsHangul', () => {
  it('checks only Hangul glyphs', () => {
    // Consolas는 설치돼 있어도 한글은 기본 글꼴로 그려 너비가 같다
    const measure: TextMeasurer = (font, text) => {
      const hangulOnly = !/[a-z0-9]/i.test(text)
      if (font.includes('"Malgun Gothic"')) return 500
      if (font.includes('"Consolas"') && !hangulOnly) return 450
      return font.endsWith('monospace') ? 400 : 360
    }
    expect(isFontInstalled('Consolas', measure)).toBe(true)
    expect(supportsHangul('Consolas', measure)).toBe(false)
    expect(supportsHangul('Malgun Gothic', measure)).toBe(true)
  })
})

describe('share image font', () => {
  it('uses the chosen app font first and falls back to Malgun Gothic', () => {
    expect(shareImageFontFamily('Maplestory')).toBe(`"Maplestory", ${SHARE_IMAGE_DEFAULT_FONT}`)
    expect(shareImageFontFamily(null)).toBe(SHARE_IMAGE_DEFAULT_FONT)
    expect(shareImageFontFamily(undefined)).toBe(SHARE_IMAGE_DEFAULT_FONT)
  })

  it('strips characters that would break the canvas font string', () => {
    expect(shareImageFontFamily('Bad"Name;')).toBe(`"BadName", ${SHARE_IMAGE_DEFAULT_FONT}`)
    expect(shareImageFontFamily('  ";"  ')).toBe(SHARE_IMAGE_DEFAULT_FONT)
  })
})

describe('installed font list', () => {
  it('dedupes, drops unusable names, and sorts', () => {
    expect(
      uniqueFontFamilies([
        { family: 'Malgun Gothic' },
        { family: 'Arial' },
        { family: 'Malgun Gothic' },
        { family: 'Bad"Name' },
        { family: '' },
        { family: 'arial black' }
      ])
    ).toEqual(['Arial', 'arial black', 'Malgun Gothic'])
  })

  it('shows Korean names for known fonts only', () => {
    expect(koreanFontName('Malgun Gothic')).toBe('맑은 고딕')
    expect(koreanFontName('Arial')).toBeNull()
    expect(koreanFontName('toString')).toBeNull()
  })
})
