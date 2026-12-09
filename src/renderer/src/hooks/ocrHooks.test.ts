import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import { fillHuntingOcrInputs, type HuntingOcrInputs } from './useHuntingOcrDraft'
import { useLatestRequest, type LatestRequest } from './useLatestRequest'

describe('useLatestRequest', () => {
  function capture(): LatestRequest {
    let request: LatestRequest | null = null
    function Probe(): null {
      request = useLatestRequest()
      return null
    }
    renderToStaticMarkup(createElement(Probe))
    if (!request) throw new Error('hook not rendered')
    return request
  }

  it('가장 최근 요청만 결과를 반영한다', () => {
    const request = capture()
    const first = request.begin()
    const second = request.begin()
    expect(request.isLatest(first)).toBe(false)
    expect(request.isLatest(second)).toBe(true)
  })

  it('창을 닫거나 초기화하면(cancel) 진행 중이던 요청 결과를 버린다', () => {
    const request = capture()
    const pending = request.begin()
    request.cancel()
    expect(request.isLatest(pending)).toBe(false)
    // 다시 연 뒤 새 요청은 반영된다
    expect(request.isLatest(request.begin())).toBe(true)
  })
})

describe('fillHuntingOcrInputs', () => {
  function inputs(overrides: Partial<HuntingOcrInputs> = {}): HuntingOcrInputs {
    return {
      mode: 'direct',
      meso: '',
      setMeso: vi.fn(),
      solErda: '',
      setSolErda: vi.fn(),
      mesoBefore: '',
      setMesoBefore: vi.fn(),
      mesoAfter: '',
      setMesoAfter: vi.fn(),
      solErdaBefore: '',
      setSolErdaBefore: vi.fn(),
      solErdaAfter: '',
      setSolErdaAfter: vi.fn(),
      clampFragments: (raw) => String(Math.min(Number(raw), 999_999)),
      ...overrides
    }
  }
  const draft = { meso: 713_350_157, solErdaFragments: 1_500_000 }

  it('사냥 전/후 [스샷]은 그 칸에 채운다 (메소는 입력 형식, 조각은 최대값으로)', () => {
    const before = inputs()
    fillHuntingOcrInputs('before', draft, before)
    expect(before.setMesoBefore).toHaveBeenCalledWith('713,350,157')
    expect(before.setSolErdaBefore).toHaveBeenCalledWith('999999')
    expect(before.setMesoAfter).not.toHaveBeenCalled()

    const after = inputs()
    fillHuntingOcrInputs('after', { meso: 1_000 }, after)
    expect(after.setMesoAfter).toHaveBeenCalledWith('1,000')
    expect(after.setSolErdaAfter).not.toHaveBeenCalled()
  })

  it('[스샷 입력]·전/후 방식: 사냥 전이 비어 있으면 사냥 전, 아니면 사냥 후', () => {
    const empty = inputs({ mode: 'diff' })
    fillHuntingOcrInputs('auto', draft, empty)
    expect(empty.setMesoBefore).toHaveBeenCalled()
    expect(empty.setSolErdaBefore).toHaveBeenCalled()

    const filled = inputs({ mode: 'diff', mesoBefore: '1', solErdaBefore: '2' })
    fillHuntingOcrInputs('auto', draft, filled)
    expect(filled.setMesoAfter).toHaveBeenCalled()
    expect(filled.setSolErdaAfter).toHaveBeenCalled()
    expect(filled.setMesoBefore).not.toHaveBeenCalled()
  })

  it('[스샷 입력]·바로 입력 방식: 획득량 칸에', () => {
    const direct = inputs()
    fillHuntingOcrInputs('auto', draft, direct)
    expect(direct.setMeso).toHaveBeenCalledWith('713,350,157')
    expect(direct.setSolErda).toHaveBeenCalledWith('999999')
  })
})
