/** 데이터를 통째로 바꾼 뒤(백업 가져오기·자동 백업 복원·개발용 샘플 데이터) 화면 스토어를 저장소 값으로 다시 채운다 */
export async function reloadAllStores(): Promise<void> {
  try {
    const [
      { useCharacterStore },
      { useSettingsStore },
      { useDropStore },
      { useLedgerStore },
      { usePresetStore },
      { useIncomeStore },
      { usePotionSessionStore }
    ] = await Promise.all([
      import('./characterStore'),
      import('./settingsStore'),
      import('./dropStore'),
      import('./ledgerStore'),
      import('./presetStore'),
      import('./incomeStore'),
      import('./potionSessionStore')
    ])

    await Promise.all([
      useCharacterStore.getState().load(),
      useSettingsStore.getState().load(),
      useDropStore.getState().load(),
      useLedgerStore.getState().load(),
      usePresetStore.getState().load(),
      usePotionSessionStore.getState().load()
    ])
    useIncomeStore.getState().recalculate()
  } catch (err) {
    console.error('Failed to reload all stores:', err)
  }
}
