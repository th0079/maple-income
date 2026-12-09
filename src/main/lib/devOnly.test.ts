import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { assertDevOnly } from './devOnly'

describe('개발 모드 전용 기능', () => {
  it('배포판(패키징된 앱)에서는 막고, 개발 모드에서는 통과시킨다', () => {
    expect(() => assertDevOnly(true, 'SQLite 레코드 검색')).toThrow(/개발 모드에서만/)
    expect(() => assertDevOnly(false, 'SQLite 레코드 검색')).not.toThrow()
  })

  it('테스트 옵션의 IPC(가상 시간 켜기, DB 검색)는 배포판 여부를 확인한다', () => {
    const scheduler = readFileSync(resolve(__dirname, '../resetScheduler.ts'), 'utf8')
    expect(scheduler).toMatch(/'dev:set-virtual-now'[\s\S]{0,300}assertDevOnly\(app\.isPackaged/)

    const storeHandlers = readFileSync(resolve(__dirname, '../ipc/storeHandlers.ts'), 'utf8')
    expect(storeHandlers).toMatch(
      /'store:search-db-records'[\s\S]{0,300}assertDevOnly\(app\.isPackaged/
    )
  })
})

describe('공지 분석·패치 IPC', () => {
  it('개발자 모드 화면에서만 쓰는 채널은 배포판 여부를 확인한다', () => {
    const source = readFileSync(resolve(__dirname, '../ipc/apiHandlers.ts'), 'utf8')
    const start = source.indexOf('DEV_ONLY_API_CHANNELS = new Set([')
    const devOnlyBlock = source.slice(start, source.indexOf('])', start))
    expect(start).toBeGreaterThan(-1)
    for (const channel of [
      'api:apply-diff-spec',
      'api:apply-diff-spec-file',
      'api:rollback-patch',
      'api:save-diff-spec',
      'api:load-diff-spec',
      'api:fetch-and-analyze-recent-notices'
    ]) {
      expect(devOnlyBlock).toContain(`'${channel}'`)
    }
    expect(source).toMatch(/if \(devOnly\) assertDevOnly\(app\.isPackaged, channel\)/)
  })
})
