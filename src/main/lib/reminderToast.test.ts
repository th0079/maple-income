import { describe, expect, it } from 'vitest'
import { buildReminderToastXml } from './reminderToast'

describe('buildReminderToastXml', () => {
  it('제목·본문·셋째 줄·진행률·아이콘을 넣고 특수 문자를 바꾼다', () => {
    const xml = buildReminderToastXml(
      {
        title: '주간 초기화 3시간 전',
        body: '보스 남은 캐릭터 3명 · 12마리',
        detail: '히어로 5 · <비숍> & "보마"',
        progress: { title: '이번 주 보스', value: 45 / 57, valueLabel: '45/57', status: '79%' }
      },
      'file:///C:/icon.png'
    )
    expect(xml).toContain('<text>주간 초기화 3시간 전</text>')
    expect(xml).toContain('<text>보스 남은 캐릭터 3명 · 12마리</text>')
    expect(xml).toContain('<text>히어로 5 · &lt;비숍&gt; &amp; &quot;보마&quot;</text>')
    expect(xml).toContain(
      '<progress title="이번 주 보스" value="0.789" valueStringOverride="45/57" status="79%"/>'
    )
    expect(xml).toContain('src="file:///C:/icon.png"')
  })

  it('빈 본문·없는 항목은 넣지 않는다', () => {
    const xml = buildReminderToastXml({ title: '우르스', body: '', attribution: '19:30' }, null)
    expect(xml.match(/<text/g)).toHaveLength(2)
    expect(xml).toContain('<text placement="attribution">19:30</text>')
    expect(xml).not.toContain('<image')
    expect(xml).not.toContain('<progress')
  })
})
