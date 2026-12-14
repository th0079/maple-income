import type {
  BossPartyMemo,
  Character,
  DropItem,
  DropPartyDistribution,
  DropRecord,
  DropStorageItem,
  DropStorageKind,
  WeeklyIncomeRecord
} from '@shared/types'
import { getReceivedShare, receivedFromKey } from '@shared/dropDistributions'
import { countsAsAcquisition, isStorageIncomeExcluded } from '@shared/dropStorage'
import {
  MAX_MEMBER_SHARE_WEIGHT,
  getMemberShareWeight,
  hasCustomShareWeights,
  isOwnCharacterName,
  normalizeMemberShareWeight
} from './bossParty'
import { getDropRecordTotal, resolveDropItemName } from './dropAnalytics'
import {
  auctionNetProceeds,
  calculatePartySplit,
  equalPartyShare,
  partyShareFromInput,
  tradeReceivedAmount
} from './partySplit'

const MAX_PARTY_SIZE = 6

export interface PartyDropEntry {
  id: string
  source: 'live' | 'settled'
  weekKey: string
  itemId: string
  itemName: string
  characterId: string
  partySize: number
  storage?: DropStorageKind
  salePrice?: number
  feeRate?: number
  myShare: number
  recordedAt?: string
  memo?: string
  splitExcluded?: boolean
  distributions?: DropPartyDistribution[]
  /** 보관 중인 아이템이면 정산을 담은 보관함 아이템 id */
  storageId?: string
  settledSource?: {
    characterId: string
    dropItemId: string
    partySize: number | undefined
    storage: DropStorageKind | undefined
    partyId?: string
    splitExcluded?: boolean
    receivedFrom?: string
  }
}

export interface PartyDropSummary {
  acquisitionCount: number
  soldCount: number
  storageCount: number
  totalSaleAmount: number
  totalMyShare: number
  /** 내가 보낼 몫이 남은 인원 */
  pendingDistributionCount: number
  /** 분배자에게서 아직 받지 못한 기록 */
  pendingReceiveCount: number
  entries: PartyDropEntry[]
}

/** 보스 파티의 드롭 인원수(1~6)를 반환한다. 파티원이 없으면 null. */
export function getPartyMemberCountForDrop(party: BossPartyMemo): number | null {
  if (party.members.length <= 0) return null
  return Math.min(MAX_PARTY_SIZE, Math.max(1, party.members.length))
}

/** 드롭 폼에서 현재 선택한 캐릭터의 파티 -> 미지정 파티 -> 나머지 순으로 정렬한다. */
export function sortPartiesForDropForm(
  parties: readonly BossPartyMemo[],
  characterId: string
): BossPartyMemo[] {
  const rankOf = (party: BossPartyMemo): number => {
    if (characterId && party.characterId === characterId) return 0
    if (!party.characterId) return 1
    return 2
  }
  return [...parties].sort((a, b) => rankOf(a) - rankOf(b))
}

export interface PartySplitMemberEntry {
  label: string
  memberName?: string
  weight: number
  isSeller: boolean
}

export interface PartyDropMemberShare {
  memberName: string
  weight: number
  ratio: number
  sendAmount: number
  receiveAmount: number
}

export interface PartyDropShareResult {
  netProceeds: number
  unitIncome: number
  recordBase: number
  sendAmount: number
  usesCustomWeights: boolean
  sellerWeight: number
  sellerRatio: number
  memberShares: PartyDropMemberShare[]
}

export interface DistributionSplitContext {
  salePrice: number
  feeRate: number
  partySize: number
  amountIsNet?: boolean
}

/** 파티원 중 판매자: 판매 캐릭터 이름과 같은 파티원, 없으면 첫 내 캐릭터 */
function findSellerMember(
  party: BossPartyMemo,
  ownCharacters: readonly Pick<Character, 'name'>[],
  sellerCharacterName?: string
): BossPartyMemo['members'][number] | undefined {
  const sellerKey = sellerCharacterName?.trim().toLowerCase() ?? ''
  return (
    (sellerKey
      ? party.members.find((m) => m.name.trim().toLowerCase() === sellerKey)
      : undefined) ?? party.members.find((m) => isOwnCharacterName(ownCharacters, m.name))
  )
}

/** 파티 분배 계산기·드롭 분배용 멤버 목록(0번 판매자, 1..partySize-1번 파티원)을 만든다. */
export function getPartySplitEntries(
  party: BossPartyMemo,
  ownCharacters: readonly Pick<Character, 'name'>[],
  partySize: number,
  sellerCharacterName?: string
): PartySplitMemberEntry[] {
  const size = Math.min(MAX_PARTY_SIZE, Math.max(1, Math.floor(partySize)))
  const sellerKey = sellerCharacterName?.trim().toLowerCase() ?? ''
  const sellerMember = findSellerMember(party, ownCharacters, sellerCharacterName)
  const sellerName =
    sellerMember?.name.trim() || sellerCharacterName?.trim() || party.characterName?.trim()
  const sellerEntry: PartySplitMemberEntry = {
    label: sellerName ? `판매자 (${sellerName})` : '판매자 (나)',
    ...(sellerMember?.name.trim() ? { memberName: sellerMember.name.trim() } : {}),
    weight: sellerMember ? getMemberShareWeight(sellerMember) : 1,
    isSeller: true
  }

  const resolvedSellerKey = sellerMember?.name.trim().toLowerCase() ?? sellerKey
  const seen = new Set<string>()
  const others: PartySplitMemberEntry[] = []
  for (const member of party.members) {
    const trimmed = member.name.trim()
    if (!trimmed) continue
    const key = trimmed.toLowerCase()
    if (seen.has(key)) continue
    if (resolvedSellerKey && key === resolvedSellerKey) continue
    if (isOwnCharacterName(ownCharacters, trimmed)) continue
    seen.add(key)
    others.push({
      label: trimmed,
      memberName: trimmed,
      weight: getMemberShareWeight(member),
      isSeller: false
    })
  }

  const entries: PartySplitMemberEntry[] = [sellerEntry]
  for (let i = 1; i < size; i++) {
    entries.push(
      others[i - 1] ?? {
        label: `파티원 ${i + 1}`,
        weight: 1,
        isSeller: false
      }
    )
  }
  return entries
}

/** 파티 분배금 계산기 행 라벨(0번 판매자, 1..partySize-1번 파티원)을 만든다. */
export function getPartySplitMemberLabels(
  party: BossPartyMemo,
  ownCharacters: readonly Pick<Character, 'name'>[],
  partySize: number
): string[] {
  return getPartySplitEntries(party, ownCharacters, partySize).map((entry) => entry.label)
}

/** 파티 분배 배율을 반영한 수익 몫과 파티원별 1:1 교환 송금액을 계산한다. */
export function computePartyDropShare(options: {
  salePrice: number
  feeRate: number
  partySize: number
  amountIsNet?: boolean
  splitExcluded?: boolean
  party?: BossPartyMemo
  ownCharacters?: readonly Pick<Character, 'name'>[]
  sellerCharacterName?: string
}): PartyDropShareResult {
  const {
    salePrice,
    feeRate,
    partySize,
    amountIsNet = false,
    splitExcluded = false,
    party,
    ownCharacters = [],
    sellerCharacterName
  } = options
  const size = Math.max(1, Math.floor(partySize))

  if (splitExcluded && size > 1) {
    const solo = partyShareFromInput(salePrice, feeRate, 1, amountIsNet)
    return {
      netProceeds: solo.netProceeds,
      unitIncome: solo.unitIncome,
      recordBase: solo.unitIncome * size,
      sendAmount: 0,
      usesCustomWeights: false,
      sellerWeight: 1,
      sellerRatio: 1,
      memberShares: []
    }
  }

  if (
    party &&
    !amountIsNet &&
    size > 1 &&
    getPartyMemberCountForDrop(party) === size &&
    hasCustomShareWeights(party.members)
  ) {
    const entries = getPartySplitEntries(party, ownCharacters, size, sellerCharacterName)
    const split = calculatePartySplit({
      salePrice,
      saleFeeRate: feeRate,
      weights: entries.map((entry) => entry.weight)
    })
    const seller = split.members[0]
    const unitIncome = Math.max(0, seller.receiveAmount)
    const recordBase = unitIncome * size
    const memberShares: PartyDropMemberShare[] = []
    for (let i = 1; i < entries.length; i++) {
      const entry = entries[i]
      const share = split.members[i]
      if (!entry.memberName || entry.weight <= 0 || !share) continue
      memberShares.push({
        memberName: entry.memberName,
        weight: entry.weight,
        ratio: share.ratio,
        sendAmount: share.sendAmount,
        receiveAmount: share.receiveAmount
      })
    }
    const positiveSends = memberShares.map((m) => m.sendAmount).filter((n) => n > 0)
    const uniqueSends = new Set(positiveSends)
    const sendAmount = uniqueSends.size === 1 ? positiveSends[0] : 0
    return {
      netProceeds: split.netProceeds,
      unitIncome,
      recordBase,
      sendAmount,
      usesCustomWeights: true,
      sellerWeight: entries[0]?.weight ?? 1,
      sellerRatio: seller.ratio,
      memberShares
    }
  }

  const share = partyShareFromInput(salePrice, feeRate, size, amountIsNet)
  return {
    netProceeds: share.netProceeds,
    unitIncome: share.unitIncome,
    recordBase: share.recordBase,
    sendAmount: share.sendAmount,
    usesCustomWeights: false,
    sellerWeight: 1,
    sellerRatio: 1 / size,
    memberShares: []
  }
}

/** 파티를 고르지 않았거나 분배자를 알 수 없을 때의 분배자 이름 */
export const DEFAULT_DISTRIBUTOR_NAME = '분배자'

/** 분배받는 기록에서 고를 수 있는 분배자 (나를 뺀 파티원 이름, 파티 인원과 상관없이) */
export function getDistributorNames(
  party: BossPartyMemo | undefined,
  ownCharacters: readonly Pick<Character, 'name'>[],
  recipientCharacterName?: string
): string[] {
  if (!party) return []
  return getPartySplitEntries(party, ownCharacters, MAX_PARTY_SIZE, recipientCharacterName)
    .slice(1)
    .flatMap((entry) => (entry.memberName ? [entry.memberName] : []))
}

export interface RecipientShareResult extends PartyDropShareResult {
  /** 분배자가 나에게 교환으로 보내는 금액 (내가 받는 금액은 교환 수수료를 뺀 unitIncome) */
  receivedSendAmount: number
}

/**
 * 다른 파티원(분배자)이 팔아 나에게 나눠 줄 때의 내 몫. 교환 수수료는 분배자가 아닌 사람 몫에만 붙으므로
 * 배율이 다르면 분배자가 누구인지에 따라 금액이 달라진다. 내가 보낼 금액(sendAmount·memberShares)은 없다
 */
export function computeRecipientShare(options: {
  salePrice: number
  feeRate: number
  partySize: number
  amountIsNet?: boolean
  party?: BossPartyMemo
  ownCharacters?: readonly Pick<Character, 'name'>[]
  recipientCharacterName?: string
  distributorName: string
}): RecipientShareResult {
  const { salePrice, feeRate, amountIsNet = false, party, ownCharacters = [] } = options
  const size = Math.max(1, Math.floor(options.partySize))
  const none = { sendAmount: 0, memberShares: [] }

  if (
    party &&
    !amountIsNet &&
    size > 1 &&
    getPartyMemberCountForDrop(party) === size &&
    hasCustomShareWeights(party.members)
  ) {
    const [me, ...others] = getPartySplitEntries(
      party,
      ownCharacters,
      size,
      options.recipientCharacterName
    )
    const distributorKey = partyWeightKey(options.distributorName)
    const distributor = others.find(
      (entry) => entry.memberName && partyWeightKey(entry.memberName) === distributorKey
    )
    if (distributor) {
      const rest = others.filter((entry) => entry !== distributor)
      const split = calculatePartySplit({
        salePrice,
        saleFeeRate: feeRate,
        weights: [distributor.weight, me.weight, ...rest.map((entry) => entry.weight)]
      })
      const mine = split.members[1]
      return {
        ...none,
        netProceeds: split.netProceeds,
        unitIncome: mine.receiveAmount,
        recordBase: mine.receiveAmount * size,
        usesCustomWeights: true,
        sellerWeight: me.weight,
        sellerRatio: mine.ratio,
        receivedSendAmount: mine.sendAmount
      }
    }
  }

  const share = partyShareFromInput(salePrice, feeRate, size, amountIsNet)
  return {
    ...none,
    netProceeds: share.netProceeds,
    unitIncome: share.unitIncome,
    recordBase: share.recordBase,
    usesCustomWeights: false,
    sellerWeight: 1,
    sellerRatio: 1 / size,
    receivedSendAmount: share.sendAmount
  }
}

/** 분배받는 기록의 정산 목록: 분배자 한 명에게서 받을 몫 */
export function buildReceivedDistributions(
  distributorName: string,
  share: Pick<RecipientShareResult, 'receivedSendAmount' | 'sellerRatio'>
): DropPartyDistribution[] {
  return [
    {
      memberName: distributorName.trim() || DEFAULT_DISTRIBUTOR_NAME,
      settled: false,
      ...(share.receivedSendAmount > 0 && { sendAmount: share.receivedSendAmount }),
      shareRatio: Math.round(share.sellerRatio * 10000) / 10000,
      direction: 'receive'
    }
  ]
}

/** 정산 상태 글자 (나눠 주는 기록은 `미정산 N/M`·`정산 완료`, 분배받는 기록은 `미수령`·`수령 완료`) */
export function distributionStatusLabel(distributions: readonly DropPartyDistribution[]): string {
  const pending = getPendingDistributionCount(distributions)
  if (getReceivedShare(distributions)) return pending > 0 ? '미수령' : '수령 완료'
  return pending > 0 ? `미정산 ${pending}/${distributions.length}` : '정산 완료'
}

/** 파티원 중 본인 캐릭터·판매 캐릭터(및 0배 제외 인원)를 제외한 정산 체크리스트를 만든다. */
export function buildInitialDistributions(
  party: BossPartyMemo,
  ownCharacters: readonly Pick<Character, 'name'>[],
  sellerCharacterName?: string,
  splitContext?: DistributionSplitContext
): DropPartyDistribution[] {
  if (splitContext && splitContext.salePrice > 0) {
    const computed = computePartyDropShare({
      salePrice: splitContext.salePrice,
      feeRate: splitContext.feeRate,
      partySize: splitContext.partySize,
      amountIsNet: splitContext.amountIsNet,
      party,
      ownCharacters,
      sellerCharacterName
    })
    if (computed.usesCustomWeights) {
      return computed.memberShares.map((share) => {
        const customWeight = normalizeMemberShareWeight(share.weight)
        return {
          memberName: share.memberName,
          settled: false,
          ...(share.sendAmount > 0 && { sendAmount: share.sendAmount }),
          ...(customWeight !== undefined && { shareWeight: customWeight }),
          shareRatio: Math.round(share.ratio * 10000) / 10000
        }
      })
    }
  }

  const sellerKey = sellerCharacterName?.trim().toLowerCase() ?? ''
  const seen = new Set<string>()
  const result: DropPartyDistribution[] = []

  for (const member of party.members) {
    const trimmed = member.name.trim()
    if (!trimmed) continue
    if (getMemberShareWeight(member) === 0) continue
    const key = trimmed.toLowerCase()
    if (seen.has(key)) continue
    if (sellerKey && key === sellerKey) continue
    if (isOwnCharacterName(ownCharacters, trimmed)) continue
    seen.add(key)
    result.push({ memberName: trimmed, settled: false })
  }

  return result
}

/** 드롭 분배 배율을 고칠 수 있는 파티원과 파티 설정 배율 */
export interface AdjustablePartyMember {
  name: string
  /** 보스 파티에 설정된 배율 (미지정 1, 0이면 분배하지 않음) */
  weight: number
}

/** 이번 드롭에서만 바꾼 배율 (파티원 이름 소문자 → 배율) */
export type PartyWeightOverrides = Record<string, number>

/** 배율 덮어쓰기 열쇠 (이름 대소문자·앞뒤 공백 무시) */
export function partyWeightKey(name: string): string {
  return name.trim().toLowerCase()
}

/**
 * 이번 드롭 분배 배율을 고칠 수 있는 파티원 (판매자·내 캐릭터는 뺀다 — 판매자 배율은 파티 설정 그대로).
 * 파티원 수가 파티 인원과 같을 때만 배율 분배가 적용되므로, 다르면 빈 목록
 */
export function getAdjustablePartyMembers(
  party: BossPartyMemo | undefined,
  ownCharacters: readonly Pick<Character, 'name'>[],
  partySize: number,
  sellerCharacterName?: string
): AdjustablePartyMember[] {
  if (!party || partySize <= 1 || getPartyMemberCountForDrop(party) !== partySize) return []
  const sellerKey = sellerCharacterName ? partyWeightKey(sellerCharacterName) : ''
  const seen = new Set<string>()
  const members: AdjustablePartyMember[] = []
  for (const member of party.members) {
    const trimmed = member.name.trim()
    const key = partyWeightKey(trimmed)
    if (!trimmed || seen.has(key)) continue
    if ((sellerKey && key === sellerKey) || isOwnCharacterName(ownCharacters, trimmed)) continue
    seen.add(key)
    members.push({ name: trimmed, weight: getMemberShareWeight(member) })
  }
  return members
}

/**
 * 판매자(나)로 분배받는 파티원과 파티 설정 배율 — 판매자 배율도 이번 드롭에서만 바꿀 수 있다.
 * 배율 분배를 쓰지 않거나(인원 불일치) 판매자가 파티원에 없으면 null
 */
export function getSellerShareMember(
  party: BossPartyMemo | undefined,
  ownCharacters: readonly Pick<Character, 'name'>[],
  partySize: number,
  sellerCharacterName?: string
): AdjustablePartyMember | null {
  if (!party || partySize <= 1 || getPartyMemberCountForDrop(party) !== partySize) return null
  const seller = findSellerMember(party, ownCharacters, sellerCharacterName)
  const name = seller?.name.trim()
  return seller && name ? { name, weight: getMemberShareWeight(seller) } : null
}

/**
 * 이번 드롭에서만 바꾼 배율을 넣은 파티 (파티 설정은 바꾸지 않는다, 0이면 분배에서 빠진다).
 * 고칠 수 있는 파티원(members)의 배율만 쓴다 — 파티를 바꾸거나 인원이 달라지면 남은 값은 무시한다
 */
export function applyPartyWeightOverrides(
  party: BossPartyMemo | undefined,
  members: readonly AdjustablePartyMember[],
  allOverrides: PartyWeightOverrides
): BossPartyMemo | undefined {
  const allowed = new Set(members.map((member) => partyWeightKey(member.name)))
  const overrides = Object.fromEntries(
    Object.entries(allOverrides).filter(([key]) => allowed.has(key))
  )
  if (!party || Object.keys(overrides).length === 0) return party
  return {
    ...party,
    members: party.members.map((member) => {
      const override = overrides[partyWeightKey(member.name)]
      return override === undefined ? member : { ...member, shareWeight: override }
    })
  }
}

/** 배율을 0.01 단위로, 0.1 단위에 아주 가까우면 0.1 단위로 맞춘다 (저장된 비율의 반올림 오차) */
function snapWeight(raw: number): number {
  const hundredth = Math.round(raw * 100) / 100
  const tenth = Math.round(raw * 10) / 10
  return Math.abs(hundredth - tenth) < 0.02 ? tenth : hundredth
}

/**
 * 저장된 정산 목록에서 그 기록의 배율을 되살린다.
 * - 다른 파티원: 목록에 있으면 저장된 배율(없으면 1), 목록에 없으면 0
 * - 판매자: 목록에 저장된 분배 비율로 거꾸로 구한다 (파티원 배율 ÷ 비율 = 전체 배율 합, 거기서 나머지 배율을 뺀다)
 * 파티 설정 배율과 같은 사람은 넣지 않는다. 정산 목록이 없으면(분배 제외·인원 불일치 등) 바꾼 것이 없다
 */
export function deriveWeightOverrides(
  party: BossPartyMemo | undefined,
  ownCharacters: readonly Pick<Character, 'name'>[],
  partySize: number,
  sellerCharacterName: string | undefined,
  distributions: readonly DropPartyDistribution[] | undefined
): PartyWeightOverrides {
  if (!party || !distributions || distributions.length === 0) return {}
  // 분배받은 기록에는 다른 파티원의 배율이 없다
  if (getReceivedShare(distributions)) return {}
  const members = getAdjustablePartyMembers(party, ownCharacters, partySize, sellerCharacterName)
  const listed = new Map(
    distributions.map((item) => [partyWeightKey(item.memberName), item] as const)
  )
  const overrides: PartyWeightOverrides = {}
  for (const member of members) {
    const key = partyWeightKey(member.name)
    const item = listed.get(key)
    const weight = item ? (normalizeMemberShareWeight(item.shareWeight) ?? 1) : 0
    if (weight !== member.weight) overrides[key] = weight
  }

  const seller = getSellerShareMember(party, ownCharacters, partySize, sellerCharacterName)
  // 비율이 가장 큰 파티원으로 구하면 반올림 오차가 가장 작다
  let reference: { weight: number; ratio: number } | null = null
  for (const item of distributions) {
    const ratio = item.shareRatio ?? 0
    const weight = normalizeMemberShareWeight(item.shareWeight) ?? 1
    if (ratio > 0 && weight > 0 && (!reference || ratio > reference.ratio)) {
      reference = { weight, ratio }
    }
  }
  if (seller) {
    let sellerWeight: number
    if (reference) {
      const withOthers = applyPartyWeightOverrides(party, members, overrides) ?? party
      const entries = getPartySplitEntries(
        withOthers,
        ownCharacters,
        partySize,
        sellerCharacterName
      )
      const restWeight = entries.slice(1).reduce((sum, entry) => sum + entry.weight, 0)
      sellerWeight = snapWeight(reference.weight / reference.ratio - restWeight)
    } else {
      // 비율이 없으면 모두 1배인 균등 분배로 등록한 기록이다
      sellerWeight = 1
    }
    if (sellerWeight >= 0 && sellerWeight !== seller.weight) {
      overrides[partyWeightKey(seller.name)] = Math.min(MAX_MEMBER_SHARE_WEIGHT, sellerWeight)
    }
  }
  return overrides
}

/**
 * 보관할 때 이번 드롭에서만 바꾼 배율을 판매·사용 창에 이어 간다.
 * 금액 없이 보관했거나(배율이 저장되지 않음) 그 뒤 파티원이 바뀌었으면 지금 파티 설정을 쓴다
 */
export function deriveStoredWeightOverrides(
  entry: DropStorageItem,
  party: BossPartyMemo | undefined,
  ownCharacters: readonly Pick<Character, 'id' | 'name'>[]
): PartyWeightOverrides {
  if (!party || !entry.salePrice || !entry.distributions?.length) return {}
  const partySize = Math.max(1, entry.partySize ?? 1)
  const sellerName = ownCharacters.find((character) => character.id === entry.characterId)?.name
  const current = new Set(
    getAdjustablePartyMembers(party, ownCharacters, partySize, sellerName).map((member) =>
      partyWeightKey(member.name)
    )
  )
  if (!entry.distributions.every((item) => current.has(partyWeightKey(item.memberName)))) return {}
  return deriveWeightOverrides(party, ownCharacters, partySize, sellerName, entry.distributions)
}

/** 정산 체크리스트를 지원하는 드롭 구분인지 (일반·보관 중·보관함 판매·보관함 사용). `판매됨`은 판매 기록이 정산을 갖는다. */
export function supportsDropDistributions(storage?: DropStorageKind): boolean {
  return storage !== 'soldLater'
}

/** 목록(금액·배율)은 base 그대로 두고, latest에 있는 파티원은 그 정산 체크 상태로 바꾼다 */
export function applySettledState(
  base: readonly DropPartyDistribution[],
  latest: readonly DropPartyDistribution[] | undefined
): DropPartyDistribution[] {
  const latestByName = new Map(
    (latest ?? []).map((item) => [partyWeightKey(item.memberName), item] as const)
  )
  return base.map((item) => {
    const state = latestByName.get(partyWeightKey(item.memberName))
    if (!state) return item
    return {
      memberName: item.memberName,
      settled: state.settled,
      ...(state.settled && state.settledAt && { settledAt: state.settledAt }),
      ...distributionExtraFields(item)
    }
  })
}

/** 파티원 이름과 정산 체크만 남긴다 (금액이 바뀌어 저장된 송금액·배율을 쓸 수 없을 때 — 균등 분배로 계산한다) */
export function withoutDistributionAmounts(
  distributions: readonly DropPartyDistribution[]
): DropPartyDistribution[] {
  return distributions.map(({ memberName, settled, settledAt, direction }) => ({
    memberName,
    settled,
    ...(settledAt && { settledAt }),
    ...(direction && { direction })
  }))
}

/** 보스 파티 미연결 다인 드롭 사용 시 기본 파티원 정산 체크리스트를 만든다. */
export function buildFallbackDistributions(partySize: number): DropPartyDistribution[] {
  const size = Math.min(MAX_PARTY_SIZE, Math.max(1, Math.floor(partySize)))
  if (size <= 1) return []
  return Array.from({ length: size - 1 }, (_, index) => ({
    memberName: `파티원 ${index + 2}`,
    settled: false
  }))
}

/** 기존 정산 체크 상태(settled·settledAt)를 보존한 채 최신 분배 목록과 합친다. */
export function syncDistributionsWithSplit(
  existing: readonly DropPartyDistribution[] | undefined,
  next: readonly DropPartyDistribution[]
): DropPartyDistribution[] {
  if (!existing || existing.length === 0) return [...next]
  const prevByName = new Map<string, DropPartyDistribution>()
  for (const item of existing) {
    prevByName.set(item.memberName.trim().toLowerCase(), item)
  }
  return next.map((item) => {
    const prev = prevByName.get(item.memberName.trim().toLowerCase())
    // 보낸 것과 받은 것은 다른 정산이라 체크를 이어 가지 않는다
    if (!prev || !prev.settled || prev.direction !== item.direction) return item
    return {
      ...item,
      settled: true,
      ...(prev.settledAt && { settledAt: prev.settledAt })
    }
  })
}

function distributionExtraFields(
  item: DropPartyDistribution
): Pick<DropPartyDistribution, 'sendAmount' | 'shareWeight' | 'shareRatio' | 'direction'> {
  return {
    ...(item.sendAmount !== undefined && { sendAmount: item.sendAmount }),
    ...(item.shareWeight !== undefined && { shareWeight: item.shareWeight }),
    ...(item.shareRatio !== undefined && { shareRatio: item.shareRatio }),
    ...(item.direction && { direction: item.direction })
  }
}

/** 미정산 인원 수를 센다. */
export function getPendingDistributionCount(
  distributions?: readonly DropPartyDistribution[]
): number {
  if (!distributions || distributions.length === 0) return 0
  return distributions.reduce((count, item) => count + (item.settled ? 0 : 1), 0)
}

/** 특정 파티원의 정산 상태를 반전한다. */
export function toggleDistributionSettled(
  distributions: readonly DropPartyDistribution[],
  memberName: string,
  nowIso: string
): DropPartyDistribution[] {
  const targetKey = memberName.trim().toLowerCase()
  return distributions.map((item) => {
    if (item.memberName.trim().toLowerCase() !== targetKey) return item
    const extra = distributionExtraFields(item)
    if (item.settled) {
      return { memberName: item.memberName, settled: false, ...extra }
    }
    return { memberName: item.memberName, settled: true, settledAt: nowIso, ...extra }
  })
}

/** 모든 파티원의 정산 상태를 일괄 설정한다. */
export function markAllDistributionsSettled(
  distributions: readonly DropPartyDistribution[],
  settled: boolean,
  nowIso: string
): DropPartyDistribution[] {
  return distributions.map((item) => {
    const extra = distributionExtraFields(item)
    return settled
      ? {
          memberName: item.memberName,
          settled: true,
          settledAt: item.settledAt ?? nowIso,
          ...extra
        }
      : { memberName: item.memberName, settled: false, ...extra }
  })
}

/** 파티 드롭의 1인당 1:1 교환 송금액을 계산한다 (2인 이상 · 판매가 양수일 때). */
export function computePartyDropTradeSendAmount(
  salePrice: number | undefined,
  feeRate: number | undefined,
  partySize: number
): number {
  if (!salePrice || salePrice <= 0 || partySize <= 1) return 0
  return equalPartyShare(salePrice, feeRate ?? 0.05, partySize).sendAmount
}

/** 특정 보스 파티에 연결된 드롭·보관함·결산 내역을 중복 없이 집계한다. */
export function summarizePartyDrops(
  partyId: string,
  records: readonly DropRecord[],
  history: readonly WeeklyIncomeRecord[],
  storage: readonly DropStorageItem[],
  items: readonly DropItem[]
): PartyDropSummary {
  const itemById = new Map(items.map((item) => [item.id, item]))
  const liveWeekKeys = new Set(records.map((record) => record.weekKey))
  const entries: PartyDropEntry[] = []
  // 보관 중인 아이템의 정산은 보관함 아이템에 있다
  const storedSettlements = storage.filter(
    (item) => item.partyId === partyId && (item.distributions?.length ?? 0) > 0
  )
  const settlementFields = (
    item: DropStorageItem
  ): Pick<PartyDropEntry, 'storageId' | 'distributions' | 'salePrice' | 'feeRate'> => ({
    storageId: item.id,
    distributions: item.distributions,
    ...(item.salePrice !== undefined && { salePrice: item.salePrice }),
    ...(item.feeRate !== undefined && { feeRate: item.feeRate })
  })
  const liveRecordIds = new Set(records.map((record) => record.id))

  let acquisitionCount = 0
  let soldCount = 0
  let totalSaleAmount = 0
  let totalMyShare = 0
  let pendingDistributionCount = 0
  let pendingReceiveCount = 0
  const countPending = (distributions: readonly DropPartyDistribution[] | undefined): void => {
    const pending = getPendingDistributionCount(distributions)
    if (getReceivedShare(distributions)) pendingReceiveCount += pending
    else pendingDistributionCount += pending
  }

  for (const record of records) {
    if (record.partyId !== partyId) continue
    const dropItem = itemById.get(record.dropItemId)
    const partySize = Math.max(1, record.partySize ?? 1)
    const myShare = getDropRecordTotal(record, dropItem)
    const entry: PartyDropEntry = {
      id: record.id,
      source: 'live',
      weekKey: record.weekKey,
      itemId: record.dropItemId,
      itemName: resolveDropItemName(record.dropItemName, dropItem?.name),
      characterId: record.characterId,
      partySize,
      ...(record.storage && { storage: record.storage }),
      ...(record.salePrice !== undefined && { salePrice: record.salePrice }),
      ...(record.feeRate !== undefined && { feeRate: record.feeRate }),
      myShare,
      recordedAt: record.recordedAt,
      ...(record.memo && { memo: record.memo }),
      ...(record.splitExcluded && { splitExcluded: true }),
      ...(record.distributions?.length && { distributions: record.distributions })
    }
    const stored =
      record.storage === 'acquired'
        ? storedSettlements.find((item) => item.acquisitionRecordId === record.id)
        : undefined
    if (stored) Object.assign(entry, settlementFields(stored))
    entries.push(entry)
    if (countsAsAcquisition(record.storage)) acquisitionCount += record.quantity
    if (!isStorageIncomeExcluded(record.storage)) {
      soldCount += record.quantity
      totalMyShare += myShare
      totalSaleAmount +=
        record.salePrice !== undefined
          ? record.salePrice * record.quantity
          : record.splitExcluded
            ? myShare
            : myShare * partySize
    }
    if (supportsDropDistributions(record.storage)) {
      countPending(entry.distributions)
    }
  }

  for (const weeklyRecord of history) {
    if (liveWeekKeys.has(weeklyRecord.weekKey)) continue
    for (const dropItem of weeklyRecord.dropItems ?? []) {
      if (dropItem.partyId !== partyId) continue
      const catalogItem = itemById.get(dropItem.dropItemId)
      const partySize = Math.max(1, dropItem.partySize ?? 1)
      const myShare = isStorageIncomeExcluded(dropItem.storage) ? 0 : dropItem.totalPrice
      const qty = Math.max(1, dropItem.quantity)
      const splitSuffix = dropItem.splitExcluded ? '__noSplit' : ''
      const receivedFrom = receivedFromKey(dropItem.distributions)
      const receivedSuffix = receivedFrom ? `__from:${receivedFrom}` : ''
      // 결산 묶음은 여러 개가 합쳐져 있어, 정산이 있는 보관 아이템은 한 개씩 따로 보여 준다
      const storedUnits =
        dropItem.storage === 'acquired'
          ? storedSettlements
              .filter(
                (item) =>
                  !(item.acquisitionRecordId && liveRecordIds.has(item.acquisitionRecordId)) &&
                  item.weekKey === weeklyRecord.weekKey &&
                  item.dropItemId === dropItem.dropItemId &&
                  item.characterId === dropItem.characterId &&
                  Math.max(1, item.partySize ?? 1) === partySize &&
                  !item.splitExcluded === !dropItem.splitExcluded
              )
              .slice(0, qty)
          : []
      for (const stored of storedUnits) {
        entries.push({
          id: `stored__${stored.id}`,
          source: 'settled',
          weekKey: weeklyRecord.weekKey,
          itemId: dropItem.dropItemId,
          itemName: resolveDropItemName(dropItem.dropItemName, catalogItem?.name),
          characterId: dropItem.characterId,
          partySize,
          storage: 'acquired',
          myShare: 0,
          recordedAt: stored.acquiredAt,
          ...(stored.memo && { memo: stored.memo }),
          ...settlementFields(stored)
        })
        countPending(stored.distributions)
      }
      if (countsAsAcquisition(dropItem.storage)) acquisitionCount += qty
      if (storedUnits.length >= qty) continue
      entries.push({
        id: `settled__${weeklyRecord.weekKey}__${dropItem.dropItemId}__${dropItem.characterId}__${partySize}__${dropItem.storage ?? ''}${splitSuffix}${receivedSuffix}`,
        source: 'settled',
        weekKey: weeklyRecord.weekKey,
        itemId: dropItem.dropItemId,
        itemName: resolveDropItemName(dropItem.dropItemName, catalogItem?.name),
        characterId: dropItem.characterId,
        partySize,
        ...(dropItem.storage && { storage: dropItem.storage }),
        ...(dropItem.salePrice !== undefined && { salePrice: dropItem.salePrice }),
        ...(dropItem.feeRate !== undefined && { feeRate: dropItem.feeRate }),
        myShare,
        ...(dropItem.recordedAt && { recordedAt: dropItem.recordedAt }),
        ...(dropItem.memo && { memo: dropItem.memo }),
        ...(dropItem.splitExcluded && { splitExcluded: true }),
        ...(dropItem.distributions?.length && { distributions: dropItem.distributions }),
        settledSource: {
          characterId: dropItem.characterId,
          dropItemId: dropItem.dropItemId,
          partySize: dropItem.partySize,
          storage: dropItem.storage,
          ...(dropItem.partyId && { partyId: dropItem.partyId }),
          ...(dropItem.splitExcluded && { splitExcluded: true }),
          receivedFrom
        }
      })
      if (!isStorageIncomeExcluded(dropItem.storage)) {
        soldCount += qty
        totalMyShare += myShare
        totalSaleAmount +=
          dropItem.salePrice !== undefined && qty === 1
            ? dropItem.salePrice
            : dropItem.splitExcluded
              ? myShare
              : myShare * partySize
      }
      if (supportsDropDistributions(dropItem.storage)) {
        countPending(dropItem.distributions)
      }
    }
  }

  const storageCount = storage.reduce(
    (count, entry) => count + (entry.partyId === partyId ? 1 : 0),
    0
  )

  entries.sort((a, b) => {
    const aMs = a.recordedAt ? Date.parse(a.recordedAt) : NaN
    const bMs = b.recordedAt ? Date.parse(b.recordedAt) : NaN
    if (Number.isFinite(aMs) && Number.isFinite(bMs) && bMs !== aMs) return bMs - aMs
    if (Number.isFinite(bMs) && !Number.isFinite(aMs)) return 1
    if (Number.isFinite(aMs) && !Number.isFinite(bMs)) return -1
    return b.weekKey.localeCompare(a.weekKey)
  })

  return {
    acquisitionCount,
    soldCount,
    storageCount,
    totalSaleAmount,
    totalMyShare,
    pendingDistributionCount,
    pendingReceiveCount,
    entries
  }
}

/** 분배 비율(0~1)을 퍼센트 문자열로 포맷한다 (예: 0.5 → 50%, 0.3333 → 33.3%). */
export function formatSharePercent(ratio: number): string {
  if (!Number.isFinite(ratio)) return '0%'
  const percent = Math.round(Math.max(0, Math.min(1, ratio)) * 1000) / 10
  return Number.isInteger(percent) ? `${percent}%` : `${percent.toFixed(1)}%`
}

export interface DistributionRatios {
  sellerRatio?: number
  memberRatios: (number | undefined)[]
}

/**
 * 분배 정산 목록과 판매 정보를 바탕으로 판매/사용자 본인 몫 비율과 파티원별 분배 비율(0~1)을 산출한다.
 * 저장된 shareRatio가 있으면 우선 쓰고, 없으면 sendAmount(차등 분배) → 균등 분배 순으로 계산한다.
 */
export function resolveDistributionRatios(options: {
  distributions: readonly DropPartyDistribution[]
  partySize?: number
  salePrice?: number
  feeRate?: number
  myShare?: number
}): DistributionRatios {
  const { distributions, partySize, salePrice, feeRate, myShare } = options
  if (distributions.length === 0) {
    return { memberRatios: [] }
  }

  const storedRatios: number[] = []
  let allHaveStoredRatio = true
  for (const item of distributions) {
    if (typeof item.shareRatio === 'number' && Number.isFinite(item.shareRatio)) {
      storedRatios.push(Math.max(0, Math.min(1, item.shareRatio)))
    } else {
      allHaveStoredRatio = false
      break
    }
  }
  if (allHaveStoredRatio) {
    const sum = storedRatios.reduce((acc, value) => acc + value, 0)
    return {
      sellerRatio: Math.max(0, Math.min(1, 1 - sum)),
      memberRatios: storedRatios
    }
  }

  const hasPerMemberSend = distributions.some((item) => item.sendAmount !== undefined)
  if (hasPerMemberSend) {
    const memberReceives = distributions.map((item) =>
      tradeReceivedAmount(Math.max(0, item.sendAmount ?? 0))
    )
    const totalSend = distributions.reduce(
      (acc, item) => acc + Math.max(0, item.sendAmount ?? 0),
      0
    )
    const sellerReceive =
      salePrice && salePrice > 0
        ? Math.max(0, auctionNetProceeds(salePrice, feeRate ?? 0) - totalSend)
        : myShare && myShare > 0
          ? myShare
          : 0
    const totalReceived = sellerReceive + memberReceives.reduce((acc, value) => acc + value, 0)
    if (totalReceived > 0) {
      return {
        sellerRatio: sellerReceive / totalReceived,
        memberRatios: memberReceives.map((receive) => receive / totalReceived)
      }
    }
  }

  const effectiveSize = Math.max(2, Math.floor(partySize ?? 0), distributions.length + 1)
  const unitRatio = 1 / effectiveSize
  return {
    sellerRatio: Math.max(0, 1 - unitRatio * distributions.length),
    memberRatios: distributions.map(() => unitRatio)
  }
}
