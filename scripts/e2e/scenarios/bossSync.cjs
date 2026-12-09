// 주간 초기화 직후 자동 모드 보스 동기화와 수동·자동 모드 전환 시나리오.
// 가상 시각이 멈춰 있어 처치 시각은 모두 VIRTUAL_NOW가 된다. 새 동기화 여부는 스케줄러 호출 횟수로 본다.

module.exports = async function bossSync(h) {
  const f = h.fixtures
  const { full, stale, manualMark, apiFailure } = f.NAMES
  const staleNames = [stale, manualMark, apiFailure]
  const byName = (chars, name) => chars.find((c) => c.name === name)
  const boss = (c, key) => c.bosses.find((b) => b.bossKey === key)
  const weekly = (c) => c.bosses.filter((b) => f.WEEKLY_KEYS.includes(b.bossKey))
  const keysOf = (c) => c.bosses.map((b) => b.bossKey)
  const restoredKeys = JSON.stringify([...f.WEEKLY_KEYS, f.BLACK_MAGE].sort())

  async function waitForMode(name, mode) {
    return h.waitFor(`${name} → ${mode}`, async () => {
      const c = byName(await h.getCharacters(), name)
      return c.bossMode === mode ? c : null
    })
  }

  // 모든 자동 캐릭터의 스케줄러 호출이 늘어난 뒤 저장이 끝날 때까지 기다린다
  async function waitForSync(label, before) {
    await h.waitFor(
      label,
      () => [full, ...staleNames].every((n) => h.schedulerCallCount(n) > (before[n] ?? 0)),
      60000
    )
    await h.sleep(800)
    return h.getCharacters()
  }

  function expectStaleKept(prefix, c) {
    const bm = boss(c, f.BLACK_MAGE)
    h.check(
      `${prefix} [${c.name}] 보스 13개 유지`,
      JSON.stringify([...keysOf(c)].sort()) === restoredKeys,
      keysOf(c).length
    )
    h.check(
      `${prefix} [${c.name}] 검은 마법사 잠금·처치 시각 유지`,
      bm?.clearState === 'locked' && bm?.clearedAt === f.BLACK_MAGE_LAST_WEEK_CLEAR,
      bm && { state: bm.clearState, clearedAt: bm.clearedAt }
    )
  }

  // ── A. 앱 시작: Main이 지난주를 결산·초기화하고, 시작 동기화가 월간만 오는 응답을 받는다 ─────────
  const timestamps = await h.getResetTimestamps()
  h.check(
    'A1 시작 시 지난주 주간 초기화 적용',
    timestamps.lastWeeklyReset === f.VIRTUAL_NOW,
    timestamps.lastWeeklyReset
  )

  const record = (await h.getIncomeHistory()).find((r) => r.weekKey === f.SETTLED_WEEK_KEY)
  const clearsOf = (name) =>
    (record?.bossIncomes ?? []).filter((b) => b.characterName === name).length
  // 미갱신 캐릭터: 주간 12 + 검은 마법사 1, 전체 캐릭터: 주간 2 (검은 마법사는 수동 잠금이라 수익 제외)
  const settled = Object.fromEntries([full, ...staleNames].map((n) => [n, clearsOf(n)]))
  h.check(
    'A2 지난주 결산에 지난주 처치 반영',
    clearsOf(full) === 2 && staleNames.every((n) => clearsOf(n) === 13),
    settled
  )

  await h.waitFor('settlement popup', h.settlementOpen, 15000).catch(() => null)
  await h.shot('A0-settlement-popup', { keepPopup: true })

  const afterStartup = await waitForSync('startup sync', {})
  for (const name of staleNames) {
    const c = byName(afterStartup, name)
    expectStaleKept('A3', c)
    h.check(
      `A4 [${name}] 주간 처치는 새 주에 맞게 미처치`,
      weekly(c).every((b) => b.clearState === 'pending' && !b.clearedAt)
    )
  }
  {
    const c = byName(afterStartup, full)
    const cleared = weekly(c)
      .filter((b) => b.clearState === 'cleared')
      .map((b) => b.bossKey)
    const bm = boss(c, f.BLACK_MAGE)
    h.check('A5 [전체 응답] 등록 보스 13개', c.bosses.length === 13, c.bosses.length)
    h.check(
      'A6 [전체 응답] API가 처치로 준 4개만 이번 주 처치',
      JSON.stringify(cleared.sort()) === JSON.stringify([...f.API_CLEARED_KEYS].sort()) &&
        weekly(c)
          .filter((b) => b.clearState === 'cleared')
          .every((b) => b.clearedAt === f.VIRTUAL_NOW),
      cleared
    )
    h.check(
      'A7 [전체 응답] 검은 마법사 수동 잠금 유지',
      bm?.clearState === 'locked' && bm?.manualLockMonth === '2026-10'
    )
  }
  await h.shot('A-startup', { card: stale })

  // ── B. [새로고침·동기화] 버튼 ─────────────────────────────────────────────
  const beforeRefresh = Object.fromEntries(
    [full, ...staleNames].map((n) => [n, h.schedulerCallCount(n)])
  )
  await h.shot('B0-before-refresh').catch(() => {}) // 결산 창을 닫고 누른다
  h.check('B1 [새로고침·동기화] 클릭', await h.clickButton('새로고침·동기화'))
  const afterRefresh = await waitForSync('refresh sync', beforeRefresh)
  for (const name of staleNames) expectStaleKept('B2', byName(afterRefresh, name))
  await h.shot('B-after-refresh', { card: manualMark })

  // ── C. 자동 → 수동 → 자동 왕복: 오래된 백업이 잠금을 덮지 않고, 다시 자동이 돼도 이번 주 처치로 바뀌지 않는다 ──
  h.check(`C1 [${stale}] 자동→수동 클릭`, await h.clickModeSwitch(stale))
  const cManual = await waitForMode(stale, 'manual')
  expectStaleKept('C2', cManual)
  h.check(`C3 [${stale}] 수동→자동 클릭`, await h.clickModeSwitch(stale))
  expectStaleKept('C4', await waitForMode(stale, 'auto'))
  await h.shot('C-roundtrip', { card: stale })

  // ── D. 수동에서 잘못 체크한 처치는 자동 전환 때 API가 확인한 것만 인정 ────────────────
  h.check(`D1 [${manualMark}] 자동→수동 클릭`, await h.clickModeSwitch(manualMark))
  await waitForMode(manualMark, 'manual')
  await h.sleep(300)
  h.check(
    `D2 [${manualMark}] 스우 [하드] 타일 클릭 (수동 처치)`,
    await h.clickBossTile(manualMark, '스우 [하드]')
  )
  await h.waitFor(
    'suu marked',
    async () =>
      boss(byName(await h.getCharacters(), manualMark), '스우__하드')?.clearState === 'cleared'
  )

  h.setSchedulerResponse(manualMark, f.suuOnlyResponse(manualMark, false))
  h.check(
    `D3 [${manualMark}] 수동→자동 클릭 (API: 스우 미처치)`,
    await h.clickModeSwitch(manualMark)
  )
  const dAuto = await waitForMode(manualMark, 'auto')
  const dSuu = boss(dAuto, '스우__하드')
  h.check(
    `D4 [${manualMark}] API가 미처치면 수동 처치 불인정`,
    dSuu?.clearState === 'pending' && !dSuu?.clearedAt,
    dSuu && { state: dSuu.clearState, clearedAt: dSuu.clearedAt }
  )
  h.check(
    `D5 [${manualMark}] 검은 마법사 잠금 유지`,
    boss(dAuto, f.BLACK_MAGE)?.clearState === 'locked'
  )
  await h.shot('D-unconfirmed', { card: manualMark })

  h.check(`D6 [${manualMark}] 자동→수동 클릭`, await h.clickModeSwitch(manualMark))
  const dManual = await waitForMode(manualMark, 'manual')
  h.check(
    `D7 [${manualMark}] 수동으로 돌아오면 수동 처치 복원`,
    boss(dManual, '스우__하드')?.clearState === 'cleared'
  )

  h.setSchedulerResponse(manualMark, f.suuOnlyResponse(manualMark, true))
  h.check(`D8 [${manualMark}] 수동→자동 클릭 (API: 스우 처치)`, await h.clickModeSwitch(manualMark))
  const dSuu2 = boss(await waitForMode(manualMark, 'auto'), '스우__하드')
  h.check(
    `D9 [${manualMark}] API가 확인하면 처치 인정`,
    dSuu2?.clearState === 'cleared' && dSuu2?.clearedAt === f.VIRTUAL_NOW,
    dSuu2 && { state: dSuu2.clearState }
  )

  // ── E. 스케줄러를 불러오지 못하면 자동으로 바꾸지 않는다 ─────────────────────
  h.check(`E1 [${apiFailure}] 자동→수동 클릭`, await h.clickModeSwitch(apiFailure))
  await waitForMode(apiFailure, 'manual')
  await h.sleep(300)
  h.setSchedulerResponse(apiFailure, { error: true })
  h.check(`E2 [${apiFailure}] 수동→자동 클릭 (스케줄러 오류)`, await h.clickModeSwitch(apiFailure))
  const message = await h
    .waitFor(
      'failure message',
      async () => {
        const text = await h.cardText(apiFailure)
        return text?.includes('자동 모드로 바꾸지 못했습니다') ? text : null
      },
      10000
    )
    .catch(() => '')
  h.check(
    `E3 [${apiFailure}] 카드에 전환 실패 안내`,
    message.includes('자동 모드로 바꾸지 못했습니다')
  )
  await h.shot('E-blocked', { card: apiFailure })
  const eChar = byName(await h.getCharacters(), apiFailure)
  h.check(
    `E4 [${apiFailure}] 수동 모드·보스 13개 유지`,
    eChar.bossMode === 'manual' && eChar.bosses.length === 13,
    { mode: eChar.bossMode, count: eChar.bosses.length }
  )

  h.setSchedulerResponse(apiFailure, null)
  await h.sleep(3200) // 안내 문구가 사라진 뒤 다시 시도
  h.check(`E5 [${apiFailure}] 수동→자동 클릭 (정상 응답)`, await h.clickModeSwitch(apiFailure))
  expectStaleKept('E6', await waitForMode(apiFailure, 'auto'))

  // ── F. 최종: 다른 캐릭터 영향 없음 ────────────────────────────────────────
  const final = await h.getCharacters()
  expectStaleKept('F1', byName(final, stale))
  h.check(`F2 [${full}] 등록 보스 13개 유지`, byName(final, full).bosses.length === 13)
  await h.shot('F-final', { card: apiFailure })
}
