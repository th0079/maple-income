import { describe, expect, it } from 'vitest'
import { isHtmlReleaseNotes, releaseNotesToMarkdown } from './releaseNotes'

/** v2.47.0 업데이트 창에 태그 그대로 보였던 GitHub 릴리스 노트 (electron-updater가 넘긴 HTML) */
const V2_47_0_HTML = `<h3>신규 기능 및 개선</h3>

<ul>

<li><strong>여러 계정 운영 (최대 5개)</strong>:

<ul>

<li>넥슨 Open API 키를 계정마다 하나씩 등록해 최대 5개 계정을 한 앱에서 사용할 수 있습니다</li>

<li>계정마다 캐릭터·보스 체크·주간 결산·드롭·가계부·사냥 기록·목표 자산이 따로 저장됩니다</li>

</ul>

</li>

<li><strong>계정 통합 프로필</strong>:

<ul>

<li>닉네임과 프로필 이미지는 모든 계정이 함께 사용합니다 (계정을 바꿔도 그대로)</li>

</ul>

</li>

<li><strong>캐릭터 스펙 수동 조회</strong>: 캐릭터 스펙 화면에 들어가거나 캐릭터를 바꿀 때 자동으로 불러오지 않고, [조회] 버튼을 눌렀을 때 불러옵니다</li>

<li><strong>문의 및 피드백 안내</strong>: 프로그램 정보 창에 버그 제보·기능 건의용 이메일(<a href="mailto:mapleincome@gmail.com">mapleincome@gmail.com</a>)을 추가했습니다</li>

<li>사이드바 맨 위 로고를 없애 메뉴를 위로 올렸습니다</li>

</ul>`

describe('업데이트 창 릴리스 노트 서식', () => {
  it('GitHub 릴리스 노트 HTML을 변경 내역 보기의 마크다운(머리글·목록·하위 목록·굵게)으로 바꾼다', () => {
    expect(releaseNotesToMarkdown(V2_47_0_HTML).split('\n')).toEqual([
      '### 신규 기능 및 개선',
      '- **여러 계정 운영 (최대 5개)**:',
      '  - 넥슨 Open API 키를 계정마다 하나씩 등록해 최대 5개 계정을 한 앱에서 사용할 수 있습니다',
      '  - 계정마다 캐릭터·보스 체크·주간 결산·드롭·가계부·사냥 기록·목표 자산이 따로 저장됩니다',
      '- **계정 통합 프로필**:',
      '  - 닉네임과 프로필 이미지는 모든 계정이 함께 사용합니다 (계정을 바꿔도 그대로)',
      '- **캐릭터 스펙 수동 조회**: 캐릭터 스펙 화면에 들어가거나 캐릭터를 바꿀 때 자동으로 불러오지 않고, [조회] 버튼을 눌렀을 때 불러옵니다',
      '- **문의 및 피드백 안내**: 프로그램 정보 창에 버그 제보·기능 건의용 이메일(mapleincome@gmail.com)을 추가했습니다',
      '- 사이드바 맨 위 로고를 없애 메뉴를 위로 올렸습니다'
    ])
  })

  it('결과에 HTML 태그가 남지 않는다', () => {
    expect(releaseNotesToMarkdown(V2_47_0_HTML)).not.toMatch(/<[a-z/]/i)
  })

  it('이미 마크다운(CHANGELOG.md·GitHub API 본문)이면 그대로 둔다', () => {
    const markdown = '### 버그 수정\n\n- **사냥 기록**: 금액 수정\n  - 하위 항목 `코드`'
    expect(isHtmlReleaseNotes(markdown)).toBe(false)
    expect(releaseNotesToMarkdown(markdown)).toBe(markdown)
  })

  it('"<조회>"처럼 꺾쇠가 들어간 글자는 태그로 보지 않는다', () => {
    const text = '- <조회> 버튼을 누르면 a < b 를 확인합니다'
    expect(isHtmlReleaseNotes(text)).toBe(false)
    expect(releaseNotesToMarkdown(text)).toBe(text)
  })

  it('h1·h2는 버전 머리글(##), 문단·줄바꿈은 줄로, 코드는 백틱으로, 엔티티는 글자로 바꾼다', () => {
    const html =
      '<h2>[2.47.0] - 2026-10-04</h2><p>첫 줄<br>둘째 줄 &amp; &lt;태그&gt; &#39;따옴표&#39;</p><ol><li><code>npm</code> 실행&nbsp;확인</li></ol>'
    expect(releaseNotesToMarkdown(html).split('\n')).toEqual([
      '## [2.47.0] - 2026-10-04',
      '첫 줄',
      "둘째 줄 & <태그> '따옴표'",
      '- `npm` 실행 확인'
    ])
  })

  it('세 단계 이상 들여쓴 목록은 하위 목록(2칸)으로 그린다', () => {
    const html = '<ul><li>1<ul><li>2<ul><li>3</li></ul></li></ul></li></ul>'
    expect(releaseNotesToMarkdown(html).split('\n')).toEqual(['- 1', '  - 2', '  - 3'])
  })
})
