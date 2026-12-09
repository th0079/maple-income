import type { ReminderMessage } from '@shared/desktopPreferences'

/** Windows 알림 XML에 넣을 글자 (특수 문자를 바꾼다) */
function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;')
}

/**
 * 알림을 Windows 알림 XML(toastXml)로 만든다 — 둥근 앱 아이콘, 제목·본문·셋째 줄, 진행률 막대, 맨 아래 작은 글씨.
 * 아이콘은 Windows가 직접 읽으므로 앱 묶음(asar) 밖의 파일 URL이어야 한다
 */
export function buildReminderToastXml(message: ReminderMessage, iconUrl: string | null): string {
  const lines = [
    `<text>${escapeXml(message.title)}</text>`,
    message.body && `<text>${escapeXml(message.body)}</text>`,
    message.detail && `<text>${escapeXml(message.detail)}</text>`,
    message.attribution && `<text placement="attribution">${escapeXml(message.attribution)}</text>`,
    iconUrl &&
      `<image placement="appLogoOverride" hint-crop="circle" src="${escapeXml(iconUrl)}"/>`,
    message.progress &&
      `<progress title="${escapeXml(message.progress.title)}" value="${message.progress.value.toFixed(3)}" valueStringOverride="${escapeXml(message.progress.valueLabel)}" status="${escapeXml(message.progress.status)}"/>`
  ].filter(Boolean)
  return [
    '<toast activationType="foreground" launch="maple-income-reminder">',
    '<visual><binding template="ToastGeneric">',
    ...lines,
    '</binding></visual>',
    '<audio src="ms-winsoundevent:Notification.Reminder"/>',
    '</toast>'
  ].join('')
}
