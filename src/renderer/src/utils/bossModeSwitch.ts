/** 자동 → 수동 전환 때 바뀌는 것 (팝업 본문) */
export function manualModeSwitchLines(hasManualBackup: boolean): string[] {
  return [
    hasManualBackup ? '보스 목록: 자동 모드 전 수동 목록으로 복구' : '보스 목록: 지금 목록 그대로',
    '이번 주 처치: 목록에 남는 보스는 유지',
    '이후 처치: 직접 체크 (스케줄러 동기화 안 함)'
  ]
}
