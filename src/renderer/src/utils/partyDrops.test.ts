import { describe, expect, it } from 'vitest'
import type {
  BossPartyMemo,
  DropItem,
  DropRecord,
  DropStorageItem,
  WeeklyIncomeRecord
} from '@shared/types'
import {
  applyPartyWeightOverrides,
  buildFallbackDistributions,
  buildInitialDistributions,
  buildReceivedDistributions,
  computeRecipientShare,
  distributionStatusLabel,
  getDistributorNames,
  deriveStoredWeightOverrides,
  deriveWeightOverrides,
  getAdjustablePartyMembers,
  getSellerShareMember,
  computePartyDropShare,
  computePartyDropTradeSendAmount,
  formatSharePercent,
  getPartyMemberCountForDrop,
  getPartySplitEntries,
  getPartySplitMemberLabels,
  getPendingDistributionCount,
  markAllDistributionsSettled,
  resolveDistributionRatios,
  sortPartiesForDropForm,
  summarizePartyDrops,
  supportsDropDistributions,
  syncDistributionsWithSplit,
  toggleDistributionSettled,
  withoutDistributionAmounts
} from './partyDrops'

function makeParty(overrides: Partial<BossPartyMemo> = {}): BossPartyMemo {
  return {
    id: 'party-1',
    title: '하드 세렌 고정팟',
    characterId: 'char-me',
    characterName: '나메이플',
    bossKey: '선택받은 세렌__하드',
    bossName: '선택받은 세렌',
    difficulty: '하드',
    members: [
      { name: '나메이플', className: '아델', level: 285 },
      { name: '파티원A', className: '비숍', level: 284 },
      { name: '파티원B', className: '나이트로드', level: 283 }
    ],
    createdAt: '2026-11-20T10:00:00.000Z',
    updatedAt: '2026-11-20T10:00:00.000Z',
    ...overrides
  }
}

describe('보관한 파티 드롭의 배율 이어 쓰기', () => {
  const OWN = [{ id: 'char-me', name: '나메이플' }]
  const weighted = makeParty({
    members: [{ name: '나메이플', shareWeight: 2 }, { name: '파티원A' }, { name: '파티원B' }]
  })
  const stored = (party: BossPartyMemo, salePrice: number, override = {}): DropStorageItem => {
    const members = [
      ...getAdjustablePartyMembers(party, OWN, 3, '나메이플'),
      getSellerShareMember(party, OWN, 3, '나메이플')!
    ]
    return {
      id: 's',
      dropItemId: 'belt',
      characterId: 'char-me',
      acquiredAt: '2026-11-20T10:00:00.000Z',
      weekKey: '2026-11-19',
      partySize: 3,
      partyId: party.id,
      ...(salePrice > 0 && { salePrice, feeRate: 0.05 }),
      distributions: buildInitialDistributions(
        applyPartyWeightOverrides(party, members, override)!,
        OWN,
        '나메이플',
        { salePrice, feeRate: 0.05, partySize: 3 }
      )
    }
  }

  it('보관할 때 바꾼 배율은 이어 쓰고, 파티 설정 그대로면 덮어쓰지 않는다', () => {
    expect(deriveStoredWeightOverrides(stored(weighted, 1e9), weighted, OWN)).toEqual({})
    const changed = stored(weighted, 1e9, { 파티원a: 3 })
    expect(deriveStoredWeightOverrides(changed, weighted, OWN)).toEqual({ 파티원a: 3 })
  })

  it('금액 없이 보관했거나 파티원이 바뀌었거나 파티를 지웠으면 지금 파티 설정을 쓴다', () => {
    expect(deriveStoredWeightOverrides(stored(weighted, 0), weighted, OWN)).toEqual({})
    const replaced = makeParty({
      members: [{ name: '나메이플', shareWeight: 2 }, { name: '파티원A' }, { name: '새파티원' }]
    })
    expect(deriveStoredWeightOverrides(stored(weighted, 1e9), replaced, OWN)).toEqual({})
    expect(deriveStoredWeightOverrides(stored(weighted, 1e9), undefined, OWN)).toEqual({})
  })

  it('지운 파티의 목록은 이름과 정산 체크만 남긴다', () => {
    const list = markAllDistributionsSettled(stored(weighted, 1e9).distributions!, true, 'T')
    expect(withoutDistributionAmounts(list)).toEqual([
      { memberName: '파티원A', settled: true, settledAt: 'T' },
      { memberName: '파티원B', settled: true, settledAt: 'T' }
    ])
  })
})

describe('partyDrops', () => {
  it('파티 인원수 보정·드롭 폼 정렬·분배 정산 초기 목록과 계산기 라벨을 만든다', () => {
    const emptyParty = makeParty({ id: 'empty', members: [] })
    const bigParty = makeParty({
      id: 'big',
      members: Array.from({ length: 8 }, (_, i) => ({ name: `유저${i}` }))
    })
    expect(getPartyMemberCountForDrop(emptyParty)).toBeNull()
    expect(getPartyMemberCountForDrop(makeParty())).toBe(3)
    expect(getPartyMemberCountForDrop(bigParty)).toBe(6)

    const pMe = makeParty({ id: 'me', characterId: 'c1' })
    const pNone = makeParty({ id: 'none', characterId: undefined })
    const pOther = makeParty({ id: 'other', characterId: 'c2' })
    expect(sortPartiesForDropForm([pOther, pNone, pMe], 'c1').map((p) => p.id)).toEqual([
      'me',
      'none',
      'other'
    ])

    const ownChars = [{ name: '나메이플' }, { name: '내부캐' }]
    const withAlt = makeParty({
      members: [
        { name: '나메이플' },
        { name: ' 내부캐 ' },
        { name: '파티원A' },
        { name: '파티원a' },
        { name: '파티원B' }
      ]
    })
    expect(buildInitialDistributions(withAlt, ownChars, '나메이플')).toEqual([
      { memberName: '파티원A', settled: false },
      { memberName: '파티원B', settled: false }
    ])

    expect(getPartySplitMemberLabels(withAlt, ownChars, 4)).toEqual([
      '판매자 (나메이플)',
      '파티원A',
      '파티원B',
      '파티원 4'
    ])
  })

  it('정산 토글·일괄 완료 및 1:1 교환액을 계산한다', () => {
    const initial = [
      { memberName: '파티원A', settled: false },
      { memberName: '파티원B', settled: false }
    ]
    expect(getPendingDistributionCount(initial)).toBe(2)

    const toggled = toggleDistributionSettled(initial, '파티원a', '2026-11-23T12:00:00.000Z')
    expect(toggled).toEqual([
      { memberName: '파티원A', settled: true, settledAt: '2026-11-23T12:00:00.000Z' },
      { memberName: '파티원B', settled: false }
    ])
    expect(getPendingDistributionCount(toggled)).toBe(1)

    const backOff = toggleDistributionSettled(toggled, '파티원A', '2026-11-23T12:05:00.000Z')
    expect(backOff[0]).toEqual({ memberName: '파티원A', settled: false })

    const allDone = markAllDistributionsSettled(toggled, true, '2026-11-23T12:10:00.000Z')
    expect(getPendingDistributionCount(allDone)).toBe(0)
    expect(allDone[0].settledAt).toBe('2026-11-23T12:00:00.000Z')
    expect(allDone[1].settledAt).toBe('2026-11-23T12:10:00.000Z')

    const allUndone = markAllDistributionsSettled(allDone, false, '2026-11-23T12:15:00.000Z')
    expect(getPendingDistributionCount(allUndone)).toBe(2)

    expect(computePartyDropTradeSendAmount(0, 0.05, 3)).toBe(0)
    expect(computePartyDropTradeSendAmount(30_0000_0000, 0.05, 1)).toBe(0)
    expect(computePartyDropTradeSendAmount(30_0000_0000, 0.05, 3)).toBeGreaterThan(0)
  })

  it('미결산·결산·보관함 파티 드롭을 중복 없이 집계한다', () => {
    const items: DropItem[] = [
      { id: 'item-1', name: '루즈 컨트롤 머신 마크', price: 15_0000_0000 },
      { id: 'item-2', name: '미트라의 분노 : 전사', price: 30_0000_0000 }
    ]
    const liveRecords: DropRecord[] = [
      {
        id: 'r-live-sold',
        characterId: 'char-1',
        dropItemId: 'item-1',
        quantity: 1,
        snapshotPrice: 14_2500_0000,
        salePrice: 15_0000_0000,
        feeRate: 0.05,
        partySize: 3,
        partyId: 'party-1',
        partyTitle: '세렌팟',
        distributions: [
          { memberName: '파티원A', settled: false },
          { memberName: '파티원B', settled: true, settledAt: '2026-11-23T10:00:00.000Z' }
        ],
        recordedAt: '2026-11-23T11:00:00.000Z',
        weekKey: '2026-11-19'
      },
      {
        id: 'r-live-acquired',
        characterId: 'char-1',
        dropItemId: 'item-2',
        quantity: 1,
        snapshotPrice: 0,
        partySize: 3,
        partyId: 'party-1',
        partyTitle: '세렌팟',
        recordedAt: '2026-11-22T11:00:00.000Z',
        weekKey: '2026-11-19',
        storage: 'acquired'
      }
    ]
    const history: WeeklyIncomeRecord[] = [
      // 이번 주와 겹치는 주차는 무시되어야 한다
      {
        id: 'h-dup',
        weekKey: '2026-11-19',
        weekEnd: '2026-11-25',
        crystalIncome: 0,
        dropIncome: 999,
        characterIncomes: [],
        dropItems: [
          {
            dropItemId: 'item-1',
            characterId: 'char-1',
            dropItemName: '중복무시',
            quantity: 1,
            totalPrice: 999,
            partyId: 'party-1'
          }
        ]
      },
      // 지난 주 결산 데이터 (판매됨 1건 + 지난주 획득 판매 1건)
      {
        id: 'h-past',
        weekKey: '2026-11-12',
        weekEnd: '2026-11-18',
        crystalIncome: 0,
        dropIncome: 10_0000_0000,
        characterIncomes: [],
        dropItems: [
          {
            dropItemId: 'item-1',
            dropItemName: '루즈 컨트롤 머신 마크',
            characterId: 'char-1',
            quantity: 1,
            totalPrice: 10_0000_0000,
            salePrice: 20_0000_0000,
            partySize: 2,
            partyId: 'party-1',
            distributions: [{ memberName: '파티원A', settled: false }],
            recordedAt: '2026-11-14T10:00:00.000Z'
          }
        ]
      }
    ]
    const storage: DropStorageItem[] = [
      {
        id: 's1',
        dropItemId: 'item-2',
        characterId: 'char-1',
        acquiredAt: '2026-11-22T11:00:00.000Z',
        weekKey: '2026-11-19',
        partySize: 3,
        partyId: 'party-1',
        partyTitle: '세렌팟'
      }
    ]

    const summary = summarizePartyDrops('party-1', liveRecords, history, storage, items)
    expect(summary.acquisitionCount).toBe(3)
    expect(summary.soldCount).toBe(2)
    expect(summary.storageCount).toBe(1)
    expect(summary.totalSaleAmount).toBe(35_0000_0000)
    expect(summary.totalMyShare).toBe(Math.floor(14_2500_0000 / 3) + 10_0000_0000)
    expect(summary.pendingDistributionCount).toBe(2)
    expect(summary.entries.map((e) => e.id)).toEqual([
      'r-live-sold',
      'r-live-acquired',
      'settled__2026-11-12__item-1__char-1__2__'
    ])
    expect(summary.entries[2].settledSource?.partyId).toBe('party-1')
  })

  it('파티원별 분배 배율을 반영한 몫·교환액·정산 목록을 계산하고 체크 상태를 동기화한다', () => {
    const ownChars = [{ name: '나메이플' }]
    const weightedParty = makeParty({
      members: [
        { name: '나메이플', shareWeight: 2 },
        { name: '파티원A', shareWeight: 1.5 },
        { name: '파티원B', shareWeight: 0.5 },
        { name: '제외멤버', shareWeight: 0 }
      ]
    })

    const entries = getPartySplitEntries(weightedParty, ownChars, 4, '나메이플')
    expect(entries.map((entry) => ({ label: entry.label, weight: entry.weight }))).toEqual([
      { label: '판매자 (나메이플)', weight: 2 },
      { label: '파티원A', weight: 1.5 },
      { label: '파티원B', weight: 0.5 },
      { label: '제외멤버', weight: 0 }
    ])

    const computed = computePartyDropShare({
      salePrice: 30_0000_0000,
      feeRate: 0.05,
      partySize: 4,
      party: weightedParty,
      ownCharacters: ownChars,
      sellerCharacterName: '나메이플'
    })
    expect(computed.usesCustomWeights).toBe(true)
    expect(computed.sellerWeight).toBe(2)
    expect(computed.sellerRatio).toBeCloseTo(0.5)
    expect(Math.floor(computed.recordBase / 4)).toBe(computed.unitIncome)
    // 서로 다른 송금액이 2종류 이상이면 단일 송금액 대신 멤버별 송금액을 제공한다
    expect(computed.sendAmount).toBe(0)
    expect(computed.memberShares.map((m) => m.memberName)).toEqual(['파티원A', '파티원B'])
    expect(computed.memberShares[0].sendAmount).toBeGreaterThan(computed.memberShares[1].sendAmount)

    // 파티 인원을 수동으로 바꾼 경우 균등 분배로 폴백한다
    const fallback = computePartyDropShare({
      salePrice: 30_0000_0000,
      feeRate: 0.05,
      partySize: 3,
      party: weightedParty,
      ownCharacters: ownChars,
      sellerCharacterName: '나메이플'
    })
    expect(fallback.usesCustomWeights).toBe(false)
    expect(fallback.memberShares).toEqual([])

    // 2인 파티에서 배율이 같지 않으면 단일 복사 금액으로 계산된다
    const twoMemberWeighted = makeParty({
      members: [
        { name: '나메이플', shareWeight: 2 },
        { name: '파티원A', shareWeight: 1 }
      ]
    })
    const twoComputed = computePartyDropShare({
      salePrice: 30_0000_0000,
      feeRate: 0.05,
      partySize: 2,
      party: twoMemberWeighted,
      ownCharacters: ownChars,
      sellerCharacterName: '나메이플'
    })
    expect(twoComputed.sendAmount).toBe(twoComputed.memberShares[0].sendAmount)
    expect(twoComputed.sendAmount).toBeGreaterThan(0)

    const initialDist = buildInitialDistributions(weightedParty, ownChars, '나메이플', {
      salePrice: 30_0000_0000,
      feeRate: 0.05,
      partySize: 4
    })
    expect(initialDist).toEqual([
      {
        memberName: '파티원A',
        settled: false,
        sendAmount: computed.memberShares[0].sendAmount,
        shareWeight: 1.5,
        shareRatio: 0.375
      },
      {
        memberName: '파티원B',
        settled: false,
        sendAmount: computed.memberShares[1].sendAmount,
        shareWeight: 0.5,
        shareRatio: 0.125
      }
    ])

    // 정산 상태 토글·일괄 설정 후에도 sendAmount·shareWeight·shareRatio가 유지된다
    const toggled = toggleDistributionSettled(initialDist, '파티원A', '2026-11-23T12:00:00.000Z')
    expect(toggled[0]).toEqual({
      memberName: '파티원A',
      settled: true,
      settledAt: '2026-11-23T12:00:00.000Z',
      sendAmount: computed.memberShares[0].sendAmount,
      shareWeight: 1.5,
      shareRatio: 0.375
    })
    const allDone = markAllDistributionsSettled(toggled, true, '2026-11-23T12:10:00.000Z')
    expect(allDone[1].sendAmount).toBe(computed.memberShares[1].sendAmount)
    expect(allDone[1].shareWeight).toBe(0.5)
    expect(allDone[1].shareRatio).toBe(0.125)

    // 판매가 변경 시에도 기존 정산 체크 상태는 유지되고 금액만 갱신된다
    const updatedDist = buildInitialDistributions(weightedParty, ownChars, '나메이플', {
      salePrice: 40_0000_0000,
      feeRate: 0.05,
      partySize: 4
    })
    const synced = syncDistributionsWithSplit(toggled, updatedDist)
    expect(synced[0].settled).toBe(true)
    expect(synced[0].settledAt).toBe('2026-11-23T12:00:00.000Z')
    expect(synced[0].sendAmount).toBeGreaterThan(computed.memberShares[0].sendAmount)
    expect(synced[1].settled).toBe(false)
  })

  it('보관함 사용 정산 지원·대체 체크리스트·수수료 0% 분배 및 used 미정산 인원 집계를 처리한다', () => {
    expect(supportsDropDistributions(undefined)).toBe(true)
    expect(supportsDropDistributions('sold')).toBe(true)
    expect(supportsDropDistributions('pastSale')).toBe(true)
    expect(supportsDropDistributions('used')).toBe(true)
    expect(supportsDropDistributions('acquired')).toBe(true)
    expect(supportsDropDistributions('soldLater')).toBe(false)

    expect(buildFallbackDistributions(1)).toEqual([])
    expect(buildFallbackDistributions(3)).toEqual([
      { memberName: '파티원 2', settled: false },
      { memberName: '파티원 3', settled: false }
    ])

    const zeroFeeShare = computePartyDropShare({
      salePrice: 20_0000_0000,
      feeRate: 0,
      partySize: 2
    })
    expect(zeroFeeShare.netProceeds).toBe(20_0000_0000)
    expect(zeroFeeShare.sendAmount).toBeGreaterThan(0)

    const items: DropItem[] = [{ id: 'item-1', name: '루즈 컨트롤 머신 마크', price: 15_0000_0000 }]
    const usedLive: DropRecord[] = [
      {
        id: 'r-used',
        characterId: 'char-1',
        dropItemId: 'item-1',
        quantity: 1,
        snapshotPrice: 0,
        salePrice: 15_0000_0000,
        feeRate: 0,
        partySize: 3,
        partyId: 'party-1',
        partyTitle: '세렌팟',
        distributions: [
          { memberName: '파티원A', settled: false },
          { memberName: '파티원B', settled: true }
        ],
        recordedAt: '2026-11-23T11:00:00.000Z',
        weekKey: '2026-11-19',
        storage: 'used'
      }
    ]
    const usedSettled: WeeklyIncomeRecord[] = [
      {
        id: 'h-used',
        weekKey: '2026-11-12',
        weekEnd: '2026-11-18',
        crystalIncome: 0,
        dropIncome: 0,
        characterIncomes: [],
        dropItems: [
          {
            dropItemId: 'item-1',
            dropItemName: '루즈 컨트롤 머신 마크',
            characterId: 'char-1',
            quantity: 1,
            totalPrice: 0,
            salePrice: 15_0000_0000,
            feeRate: 0,
            partySize: 2,
            partyId: 'party-1',
            distributions: [{ memberName: '파티원A', settled: false }],
            storage: 'used'
          }
        ]
      }
    ]

    const summary = summarizePartyDrops('party-1', usedLive, usedSettled, [], items)
    expect(summary.acquisitionCount).toBe(2)
    expect(summary.soldCount).toBe(0)
    expect(summary.totalSaleAmount).toBe(0)
    expect(summary.totalMyShare).toBe(0)
    expect(summary.pendingDistributionCount).toBe(2)
  })

  it('분배 제외(독식) 설정 시 100% 실수령액과 파티 요약 분배 제외 플래그를 유지한다', () => {
    const share = computePartyDropShare({
      salePrice: 30_0000_0000,
      feeRate: 0.05,
      partySize: 3,
      splitExcluded: true,
      party: makeParty({
        members: [
          { name: '나메이플', shareWeight: 2 },
          { name: '파티원A', shareWeight: 1 },
          { name: '파티원B', shareWeight: 1 }
        ]
      }),
      ownCharacters: [{ name: '나메이플' }],
      sellerCharacterName: '나메이플'
    })
    expect(share.netProceeds).toBe(28_5000_0000)
    expect(share.unitIncome).toBe(28_5000_0000)
    expect(Math.floor(share.recordBase / 3)).toBe(28_5000_0000)
    expect(share.sendAmount).toBe(0)
    expect(share.memberShares).toEqual([])
    expect(share.sellerRatio).toBe(1)

    const items: DropItem[] = [{ id: 'item-1', name: '루즈 컨트롤 머신 마크', price: 30_0000_0000 }]
    const liveRecords: DropRecord[] = [
      {
        id: 'r-no-split',
        characterId: 'char-1',
        dropItemId: 'item-1',
        quantity: 1,
        snapshotPrice: share.recordBase,
        partySize: 3,
        partyId: 'party-1',
        partyTitle: '세렌팟',
        splitExcluded: true,
        recordedAt: '2026-11-23T11:00:00.000Z',
        weekKey: '2026-11-19'
      }
    ]
    const settledHistory: WeeklyIncomeRecord[] = [
      {
        id: 'h-no-split',
        weekKey: '2026-11-12',
        weekEnd: '2026-11-18',
        crystalIncome: 0,
        dropIncome: 28_5000_0000,
        characterIncomes: [],
        dropItems: [
          {
            dropItemId: 'item-1',
            dropItemName: '루즈 컨트롤 머신 마크',
            characterId: 'char-1',
            quantity: 1,
            totalPrice: 28_5000_0000,
            partySize: 3,
            partyId: 'party-1',
            splitExcluded: true
          }
        ]
      }
    ]

    const summary = summarizePartyDrops('party-1', liveRecords, settledHistory, [], items)
    expect(summary.totalMyShare).toBe(28_5000_0000 * 2)
    expect(summary.totalSaleAmount).toBe(28_5000_0000 * 2)
    expect(summary.pendingDistributionCount).toBe(0)
    expect(summary.entries[0].splitExcluded).toBe(true)
    expect(summary.entries[1].id).toBe('settled__2026-11-12__item-1__char-1__3____noSplit')
    expect(summary.entries[1].splitExcluded).toBe(true)
    expect(summary.entries[1].settledSource?.splitExcluded).toBe(true)
  })

  it('정산 분배 비율을 저장된 shareRatio·기존 차등 송금액·균등 분배 순으로 계산해 포맷한다', () => {
    expect(formatSharePercent(0.5)).toBe('50%')
    expect(formatSharePercent(0.25)).toBe('25%')
    expect(formatSharePercent(1 / 3)).toBe('33.3%')
    expect(formatSharePercent(1 / 6)).toBe('16.7%')
    expect(resolveDistributionRatios({ distributions: [] })).toEqual({ memberRatios: [] })

    // 1. 저장된 shareRatio가 있으면 우선 사용
    const stored = resolveDistributionRatios({
      distributions: [
        { memberName: '파티원A', settled: false, shareWeight: 1, shareRatio: 0.25 },
        { memberName: '파티원B', settled: false, shareWeight: 2, shareRatio: 0.5 }
      ],
      partySize: 3
    })
    expect(stored.sellerRatio).toBeCloseTo(0.25)
    expect(stored.memberRatios[0]).toBeCloseTo(0.25)
    expect(stored.memberRatios[1]).toBeCloseTo(0.5)

    // 2. shareRatio가 없는 기존 차등 분배(판매·사용)도 sendAmount로 역산
    const ownChars = [{ name: '나메이플' }]
    const party312 = makeParty({
      members: [
        { name: '나메이플', shareWeight: 3 },
        { name: '파티원A', shareWeight: 1 },
        { name: '파티원B', shareWeight: 2 }
      ]
    })
    const soldShare = computePartyDropShare({
      salePrice: 30_0000_0000,
      feeRate: 0.05,
      partySize: 3,
      party: party312,
      ownCharacters: ownChars,
      sellerCharacterName: '나메이플'
    })
    const legacySold = resolveDistributionRatios({
      distributions: soldShare.memberShares.map((m) => ({
        memberName: m.memberName,
        settled: false,
        sendAmount: m.sendAmount,
        shareWeight: m.weight
      })),
      partySize: 3,
      salePrice: 30_0000_0000,
      feeRate: 0.05,
      myShare: soldShare.unitIncome
    })
    expect(formatSharePercent(legacySold.sellerRatio ?? 0)).toBe('50%')
    expect(formatSharePercent(legacySold.memberRatios[0] ?? 0)).toBe('16.7%')
    expect(formatSharePercent(legacySold.memberRatios[1] ?? 0)).toBe('33.3%')

    const usedShare = computePartyDropShare({
      salePrice: 30_0000_0000,
      feeRate: 0,
      partySize: 3,
      party: party312,
      ownCharacters: ownChars,
      sellerCharacterName: '나메이플'
    })
    const legacyUsed = resolveDistributionRatios({
      distributions: usedShare.memberShares.map((m) => ({
        memberName: m.memberName,
        settled: false,
        sendAmount: m.sendAmount,
        shareWeight: m.weight
      })),
      partySize: 3,
      salePrice: 30_0000_0000,
      feeRate: 0,
      myShare: 0
    })
    expect(formatSharePercent(legacyUsed.sellerRatio ?? 0)).toBe('50%')
    expect(formatSharePercent(legacyUsed.memberRatios[0] ?? 0)).toBe('16.7%')
    expect(formatSharePercent(legacyUsed.memberRatios[1] ?? 0)).toBe('33.3%')

    // 3. 동일비율(균등) 3인 분배
    const equal = resolveDistributionRatios({
      distributions: [
        { memberName: '파티원A', settled: false },
        { memberName: '파티원B', settled: false }
      ],
      partySize: 3
    })
    expect(formatSharePercent(equal.sellerRatio ?? 0)).toBe('33.3%')
    expect(equal.memberRatios.map((ratio) => formatSharePercent(ratio ?? 0))).toEqual([
      '33.3%',
      '33.3%'
    ])
  })
})

describe('드롭 분배 배율 일회성 변경', () => {
  const own = [{ name: '나메이플' }]
  const party = makeParty({
    members: [
      { name: '나메이플', shareWeight: 1.5 },
      { name: '파티원A' },
      { name: '파티원B', shareWeight: 2 },
      { name: '파티원C' },
      { name: '배율0', shareWeight: 0 }
    ]
  })
  const sale = { salePrice: 1_000_000_000, feeRate: 0.05, partySize: 5 }

  it('판매자(나)와 다른 파티원, 파티 설정 배율을 보여 준다', () => {
    expect(getSellerShareMember(party, own, 5, '나메이플')).toEqual({
      name: '나메이플',
      weight: 1.5
    })
    expect(getAdjustablePartyMembers(party, own, 5, '나메이플')).toEqual([
      { name: '파티원A', weight: 1 },
      { name: '파티원B', weight: 2 },
      { name: '파티원C', weight: 1 },
      { name: '배율0', weight: 0 }
    ])
    // 파티원 수(5)와 파티 인원이 다르면 배율 분배가 적용되지 않는다
    expect(getAdjustablePartyMembers(party, own, 4, '나메이플')).toEqual([])
    expect(getSellerShareMember(party, own, 4, '나메이플')).toBeNull()
  })

  it('내 배율·파티원 배율을 이번 분배에만 바꾸고(0이면 빠짐), 수정할 때 정산 목록에서 되살린다', () => {
    const seller = getSellerShareMember(party, own, 5, '나메이플')!
    const members = getAdjustablePartyMembers(party, own, 5, '나메이플')
    const overrides = { 나메이플: 3, 파티원c: 0, 배율0: 1 }
    const split = applyPartyWeightOverrides(party, [seller, ...members], overrides)
    // 원래 파티 설정은 그대로
    expect(party.members.find((m) => m.name === '나메이플')?.shareWeight).toBe(1.5)
    expect(split?.members.map((m) => [m.name, m.shareWeight])).toEqual([
      ['나메이플', 3],
      ['파티원A', undefined],
      ['파티원B', 2],
      ['파티원C', 0],
      ['배율0', 1]
    ])
    const share = computePartyDropShare({
      ...sale,
      party: split,
      ownCharacters: own,
      sellerCharacterName: '나메이플'
    })
    expect(share.sellerWeight).toBe(3)
    // 판매자 3 : A 1 : B 2 : 배율0 1 → 판매자 몫 3/7
    expect(share.sellerRatio).toBeCloseTo(3 / 7, 6)
    const distributions = buildInitialDistributions(split!, own, '나메이플', sale)
    expect(distributions.map((item) => item.memberName)).toEqual(['파티원A', '파티원B', '배율0'])
    // 정산 목록의 배율·비율로 되살리면 파티 설정과 다른 것만 (내 배율 3은 비율로 거꾸로 구한다)
    expect(deriveWeightOverrides(party, own, 5, '나메이플', distributions)).toEqual({
      파티원c: 0,
      배율0: 1,
      나메이플: 3
    })
    expect(deriveWeightOverrides(party, own, 5, '나메이플', undefined)).toEqual({})
  })

  it('내 배율만 바꿔도 되살린다 (소수 배율 포함)', () => {
    const seller = getSellerShareMember(party, own, 5, '나메이플')!
    const members = getAdjustablePartyMembers(party, own, 5, '나메이플')
    for (const sellerWeight of [0.5, 1, 2.5, 7]) {
      const split = applyPartyWeightOverrides(party, [seller, ...members], {
        나메이플: sellerWeight
      })
      const distributions = buildInitialDistributions(split!, own, '나메이플', sale)
      expect(deriveWeightOverrides(party, own, 5, '나메이플', distributions)).toEqual({
        나메이플: sellerWeight
      })
    }
  })

  it('모두 1배로 바꿔 균등 분배한 기록은 내 배율도 1로 되살린다 (비율이 저장되지 않는다)', () => {
    const seller = getSellerShareMember(party, own, 5, '나메이플')!
    const members = getAdjustablePartyMembers(party, own, 5, '나메이플')
    const split = applyPartyWeightOverrides(party, [seller, ...members], {
      나메이플: 1,
      파티원b: 1,
      배율0: 1
    })
    const distributions = buildInitialDistributions(split!, own, '나메이플', sale)
    expect(distributions.every((item) => item.shareRatio === undefined)).toBe(true)
    expect(deriveWeightOverrides(party, own, 5, '나메이플', distributions)).toEqual({
      파티원b: 1,
      배율0: 1,
      나메이플: 1
    })
  })

  it('고칠 수 없는 파티원 값은 무시하고, 바꾼 것이 없으면 파티를 그대로 쓴다', () => {
    const members = getAdjustablePartyMembers(party, own, 5, '나메이플')
    expect(applyPartyWeightOverrides(party, members, {})).toBe(party)
    expect(applyPartyWeightOverrides(party, members, { 나메이플: 9, 모르는사람: 3 })).toBe(party)
    expect(applyPartyWeightOverrides(party, [], { 파티원a: 3 })).toBe(party)
  })
})

describe('분배받는 드롭 (다른 파티원이 판 경우)', () => {
  const OWN = [{ name: '나메이플' }]
  const base = {
    salePrice: 30_0000_0000,
    feeRate: 0.05,
    partySize: 3,
    ownCharacters: OWN,
    recipientCharacterName: '나메이플',
    distributorName: '파티원A'
  }

  it('균등 분배면 분배자가 파티원에게 보내 주는 몫과 같고, 내가 보낼 금액은 없다', () => {
    const sent = computePartyDropShare({
      salePrice: base.salePrice,
      feeRate: base.feeRate,
      partySize: 3,
      party: makeParty(),
      ownCharacters: OWN
    })
    const received = computeRecipientShare({ ...base, party: makeParty() })
    expect(received.unitIncome).toBe(sent.unitIncome)
    expect(received.receivedSendAmount).toBe(sent.sendAmount)
    expect(received).toMatchObject({ sendAmount: 0, memberShares: [], usesCustomWeights: false })
    expect(received.recordBase).toBe(received.unitIncome * 3)
  })

  it('배율이 다르면 분배자를 판매자로 두고 내 배율만큼 받는다', () => {
    const party = makeParty({
      members: [{ name: '나메이플', shareWeight: 2 }, { name: '파티원A' }, { name: '파티원B' }]
    })
    const received = computeRecipientShare({ ...base, party })
    // 같은 배율을 분배자(파티원A) 쪽에서 계산한 내 몫과 같다
    const fromDistributor = computePartyDropShare({
      salePrice: base.salePrice,
      feeRate: base.feeRate,
      partySize: 3,
      party,
      sellerCharacterName: '파티원A'
    }).memberShares.find((share) => share.memberName === '나메이플')
    expect(received.unitIncome).toBe(fromDistributor?.receiveAmount)
    expect(received.receivedSendAmount).toBe(fromDistributor?.sendAmount)
    expect(received.sellerRatio).toBeCloseTo(0.5)
  })

  it('내 배율이 0이면 받을 몫이 없다', () => {
    const party = makeParty({
      members: [{ name: '나메이플', shareWeight: 0 }, { name: '파티원A' }, { name: '파티원B' }]
    })
    expect(computeRecipientShare({ ...base, party }).unitIncome).toBe(0)
  })

  it('분배자는 나를 뺀 파티원 중에서 고른다', () => {
    expect(getDistributorNames(makeParty(), OWN, '나메이플')).toEqual(['파티원A', '파티원B'])
    expect(getDistributorNames(undefined, OWN, '나메이플')).toEqual([])
  })

  it('받았는지 체크를 바꿔도 받는 방향과 금액이 남고, 상태 글자는 미수령·수령 완료다', () => {
    const list = buildReceivedDistributions('파티원A', {
      receivedSendAmount: 100,
      sellerRatio: 0.5
    })
    expect(distributionStatusLabel(list)).toBe('미수령')
    const toggled = toggleDistributionSettled(list, '파티원A', '2026-12-14T00:00:00.000Z')
    expect(toggled[0]).toMatchObject({ direction: 'receive', sendAmount: 100, settled: true })
    expect(distributionStatusLabel(toggled)).toBe('수령 완료')
    expect(markAllDistributionsSettled(toggled, false, '')[0].direction).toBe('receive')
    expect(distributionStatusLabel([{ memberName: '파티원A', settled: false }])).toBe('미정산 1/1')
  })

  it('나눠 주는 기록과 받는 기록 사이에는 정산 체크를 이어 가지 않는다', () => {
    const sent = [{ memberName: '파티원A', settled: true }]
    const received = buildReceivedDistributions('파티원A', {
      receivedSendAmount: 100,
      sellerRatio: 0.5
    })
    expect(syncDistributionsWithSplit(sent, received)[0].settled).toBe(false)
  })

  it('보스 파티 집계에서 미수령은 미정산 인원에 세지 않는다', () => {
    const record: DropRecord = {
      id: 'r1',
      characterId: 'char-me',
      dropItemId: 'belt',
      quantity: 1,
      snapshotPrice: 300,
      partySize: 3,
      partyId: 'party-1',
      recordedAt: '2026-12-14T00:00:00.000Z',
      weekKey: '2026-12-10',
      distributions: buildReceivedDistributions('파티원A', {
        receivedSendAmount: 100,
        sellerRatio: 1 / 3
      })
    }
    const summary = summarizePartyDrops('party-1', [record], [], [], [])
    expect(summary).toMatchObject({ pendingDistributionCount: 0, pendingReceiveCount: 1 })
  })
})
