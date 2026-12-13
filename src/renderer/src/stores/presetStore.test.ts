import { beforeEach, describe, expect, it, vi } from 'vitest'
import { resetFakeWindow, stubApi } from '../test/fakeWindow'
import { usePresetStore } from './presetStore'

describe('presetStore 이름 변경 및 삭제 되돌리기', () => {
  beforeEach(() => {
    resetFakeWindow()
    stubApi('setBossPresets', vi.fn().mockResolvedValue(undefined))
    usePresetStore.setState({
      loaded: true,
      presets: [
        {
          id: 'p1',
          name: '하스데 솔플',
          createdAt: '2026-10-01T00:00:00.000Z',
          bosses: []
        },
        {
          id: 'p2',
          name: '검마 6인',
          createdAt: '2026-10-02T00:00:00.000Z',
          bosses: []
        }
      ]
    })
  })

  it('이름 변경은 앞뒤 공백을 정리하고 빈 이름은 무시한다', () => {
    usePresetStore.getState().renamePreset('p1', '  하스데 2인  ')
    expect(usePresetStore.getState().presets.find((p) => p.id === 'p1')?.name).toBe('하스데 2인')

    usePresetStore.getState().renamePreset('p1', '   ')
    expect(usePresetStore.getState().presets.find((p) => p.id === 'p1')?.name).toBe('하스데 2인')
  })

  it('삭제한 프리셋을 원래 자리로 되돌린다', async () => {
    const before = usePresetStore.getState().presets
    usePresetStore.getState().deletePreset('p1')
    const after = usePresetStore.getState().presets
    expect(after.map((p) => p.id)).toEqual(['p2'])

    const restored = await usePresetStore.getState().restorePresets(before, after)
    expect(restored).toBe(true)
    expect(usePresetStore.getState().presets.map((p) => p.id)).toEqual(['p1', 'p2'])
  })

  it('삭제 후 다른 프리셋이 바뀌어도 그 변경은 두고 되돌린다', async () => {
    const before = usePresetStore.getState().presets
    usePresetStore.getState().deletePreset('p1')
    const after = usePresetStore.getState().presets

    // 그 사이 다른 프리셋 이름 변경
    usePresetStore.getState().renamePreset('p2', '바뀐 이름')

    const restored = await usePresetStore.getState().restorePresets(before, after)
    expect(restored).toBe(true)
    expect(usePresetStore.getState().presets.map((p) => p.id)).toEqual(['p1', 'p2'])
    expect(usePresetStore.getState().presets[1].name).toBe('바뀐 이름')
  })

  it('로드 전이거나 저장에 실패하면 상태를 롤백하고 false를 반환한다', async () => {
    const before = usePresetStore.getState().presets
    usePresetStore.getState().deletePreset('p1')
    const after = usePresetStore.getState().presets

    usePresetStore.setState({ loaded: false })
    expect(await usePresetStore.getState().restorePresets(before, after)).toBe(false)

    usePresetStore.setState({ loaded: true })
    stubApi('setBossPresets', vi.fn().mockRejectedValue(new Error('IPC 오류')))
    expect(await usePresetStore.getState().restorePresets(before, after)).toBe(false)
    expect(usePresetStore.getState().presets.map((p) => p.id)).toEqual(['p2'])
  })
})
