import type { RefreshCharactersResult } from '../../stores/characterStore'

/**
 * 대시보드 [새로고침·동기화] 결과 안내. 일부라도 실패하면 무엇이 몇 명 실패했는지 알려 주고,
 * 모두 성공하면 빈 문자열(안내 없음)을 돌려준다.
 */
export function formatRefreshFailureMessage(result: RefreshCharactersResult): string {
  const failures: string[] = []
  if (result.failedCount > 0) failures.push(`캐릭터 정보 ${result.failedCount}명`)
  if (result.scheduler.failedCount > 0) failures.push(`스케줄러 ${result.scheduler.failedCount}명`)
  if (failures.length === 0) return ''
  return `${failures.join(' · ')}의 갱신에 실패했습니다. 잠시 후 다시 시도해 주세요.`
}
