/** 저장 시각(ISO 또는 ms) → `저장된 정보` 표시에 쓰는 `11-19 13:20` (KST) */
export function formatSavedAt(savedAt: string | number): string {
  const time = typeof savedAt === 'number' ? savedAt : Date.parse(savedAt)
  const kst = new Date(time + 9 * 60 * 60 * 1000).toISOString()
  return `${kst.slice(5, 10)} ${kst.slice(11, 16)}`
}
