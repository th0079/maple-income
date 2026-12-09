import { useEffect, useMemo, useRef, useState } from 'react'
import { formatMeso } from '../../../utils/incomeCalculator'
import { formatMesoInput, parseMesoInput } from '../../../utils/koreanNumber'
import { useDropStore } from '../../../stores/dropStore'
import { notifySuccess } from '../../../stores/noticeStore'
import { registerDropItemPrice } from '../../../utils/dropItemPrice'
import { reportPersistError } from '../../../utils/errorReporting'
import type { EquipItem } from '../../CharacterEquipment/types'
import {
  SOUL_AMPLIFICATION_STAGES,
  calculateSoulAmplification,
  formatAmplificationRatePercent,
  getAmplificationRate,
  getFailuresFromAmplificationRate,
  type SoulAmplificationLevel,
  type SoulAmplificationResult
} from '../lib/soulAmplification'

export const SOUL_CURRENT_LEVELS = [0, 1, 2, 3, 4] as const
export type SoulCurrentLevel = (typeof SOUL_CURRENT_LEVELS)[number]

/** 무기의 지금 증폭 단계 (응답이 없거나 범위 밖이면 0) */
export function getItemAmplification(item: EquipItem): SoulCurrentLevel {
  const value = Number(item.soul_potential_amplified_grade)
  return SOUL_CURRENT_LEVELS.find((level) => level === value) ?? 0
}

export interface SoulAmplificationState {
  currentLevel: SoulCurrentLevel
  /** 목표 증폭 단계 (지금 단계와 같으면 증폭하지 않는다, 최소 1) */
  targetLevel: SoulAmplificationLevel
  failures: string
  /** 인게임 현재 성공률(%) 입력값 (실패 횟수와 양방향 연동) */
  rateText: string
  setCurrentLevel: (level: SoulCurrentLevel) => void
  setTargetLevel: (level: SoulAmplificationLevel) => void
  setFailures: (value: string) => void
  setRateText: (value: string) => void
  /** 성공률 입력 포커스를 벗어나면 역산된 실패 횟수의 실제 단계 확률로 표기를 맞춘다 */
  commitRateText: () => void
  /** 증폭이 끝난 뒤의 단계 — 소울 잠재능력 옵션 확률표는 이 단계로 찾는다 */
  levelAfter: SoulAmplificationLevel
  priceText: (level: SoulAmplificationLevel) => string
  setPriceText: (level: SoulAmplificationLevel, raw: string) => void
  canRegister: (level: SoulAmplificationLevel) => boolean
  registerPrice: (level: SoulAmplificationLevel) => Promise<void>
  registering: SoulAmplificationLevel | null
  dropLoaded: boolean
  /** 증폭할 단계가 없으면 null */
  result: SoulAmplificationResult | null
  /** 증폭할 단계 중 에테르 시세를 모르는 단계가 있는지 */
  missingPrice: boolean
  reset: () => void
}

/**
 * 소울 증폭 입력·계산 상태 (강화 기록 > 소울 잠재능력 > 기댓값 계산).
 * 소울 에테르 시세는 드롭 아이템 시세와 양방향: 드롭 시세가 바뀌면 그 단계 직접 입력값을 비우고, 입력값을 등록할 수 있다
 */
export function useSoulAmplification(enabled = true): SoulAmplificationState {
  const dropItems = useDropStore((state) => state.items)
  const dropLoaded = useDropStore((state) => state.loaded)
  const [currentLevel, setCurrent] = useState<SoulCurrentLevel>(0)
  const [targetLevel, setTarget] = useState<SoulAmplificationLevel>(4)
  const [failures, setFailuresState] = useState('')
  /** 사용자가 성공률 칸에 직접 입력 중인 문자열 (null이면 failures 기준 성공률을 보여 준다) */
  const [rateInput, setRateInput] = useState<string | null>(null)
  /** 직접 고친 시세 (고치지 않은 단계는 드롭 아이템 시세를 쓴다) */
  const [priceInputs, setPriceInputs] = useState<Partial<Record<SoulAmplificationLevel, string>>>(
    {}
  )
  const [registering, setRegistering] = useState<SoulAmplificationLevel | null>(null)

  // 드롭 아이템에 등록한 소울 에테르 시세를 기본값으로 쓴다 (쓰지 않는 화면에서는 불러오지 않는다)
  useEffect(() => {
    if (!enabled || dropLoaded) return
    useDropStore
      .getState()
      .load()
      .catch(() => undefined)
  }, [dropLoaded, enabled])

  const dropPrices = useMemo(() => {
    const prices: Partial<Record<SoulAmplificationLevel, number>> = {}
    for (const stage of SOUL_AMPLIFICATION_STAGES) {
      const item = dropItems.find((candidate) => candidate.name === stage.etherName)
      if (item && item.price > 0) prices[stage.level] = item.price
    }
    return prices
  }, [dropItems])

  const clearInputs = (levels: readonly SoulAmplificationLevel[]): void =>
    setPriceInputs((prev) => {
      const next = { ...prev }
      for (const level of levels) delete next[level]
      return next
    })

  // 드롭 아이템 시세가 바뀌면(드롭 아이템 페이지·이 화면에서 등록) 그 단계의 직접 입력값을 비워 새 시세를 보여 준다
  const lastDropPrices = useRef(dropPrices)
  useEffect(() => {
    const previous = lastDropPrices.current
    lastDropPrices.current = dropPrices
    const changed = SOUL_AMPLIFICATION_STAGES.filter(
      (stage) => previous[stage.level] !== dropPrices[stage.level]
    ).map((stage) => stage.level)
    if (changed.length > 0) clearInputs(changed)
  }, [dropPrices])

  const priceText = (level: SoulAmplificationLevel): string =>
    priceInputs[level] ?? (dropPrices[level] ? formatMesoInput(String(dropPrices[level])) : '')

  const canRegister = (level: SoulAmplificationLevel): boolean => {
    const typed = priceInputs[level]
    if (typed === undefined) return false
    const price = parseMesoInput(typed)
    return price > 0 && price !== dropPrices[level]
  }

  async function registerPrice(level: SoulAmplificationLevel): Promise<void> {
    const stage = SOUL_AMPLIFICATION_STAGES.find((candidate) => candidate.level === level)
    const price = parseMesoInput(priceInputs[level] ?? '')
    if (!stage || price <= 0) return
    setRegistering(level)
    try {
      await registerDropItemPrice(stage.etherName, price)
      notifySuccess(`${stage.etherName} 시세 등록 · ${formatMeso(price)}`)
      // 같은 시세로 다시 등록하면 시세가 바뀌지 않으므로 여기서도 입력값을 비운다
      clearInputs([level])
    } catch (err) {
      reportPersistError(err)
    } finally {
      setRegistering(null)
    }
  }

  const etherPrices = Object.fromEntries(
    SOUL_AMPLIFICATION_STAGES.map((stage) => [stage.level, parseMesoInput(priceText(stage.level))])
  ) as Record<SoulAmplificationLevel, number>

  const firstStage =
    targetLevel > currentLevel
      ? SOUL_AMPLIFICATION_STAGES.find((stage) => stage.level === currentLevel + 1)
      : undefined

  const rateText =
    rateInput !== null
      ? rateInput
      : firstStage && failures !== ''
        ? formatAmplificationRatePercent(getAmplificationRate(firstStage, Number(failures)))
        : ''

  const result =
    targetLevel > currentLevel
      ? calculateSoulAmplification({
          currentLevel: currentLevel as 0 | 1 | 2 | 3,
          targetLevel,
          currentFailures: failures === '' ? 0 : Number(failures),
          etherPrices
        })
      : null

  function setCurrentLevel(level: SoulCurrentLevel): void {
    setCurrent(level)
    // 단계를 바꾸면 그 단계의 게이지는 다시 입력한다
    setFailuresState('')
    setRateInput(null)
    // 목표는 지금 단계 이상 (지금 단계와 같으면 증폭하지 않는다)
    setTarget((prev) => (prev < level ? (level as SoulAmplificationLevel) : prev))
  }

  function setTargetLevel(level: SoulAmplificationLevel): void {
    setTarget(level)
    if (level <= currentLevel) setRateInput(null)
  }

  function setFailures(value: string): void {
    setRateInput(null)
    setFailuresState(value)
  }

  function setRateText(raw: string): void {
    if (raw === '') {
      setRateInput(null)
      setFailuresState('')
      return
    }
    setRateInput(raw)
    if (!firstStage) return
    const nextFailures = getFailuresFromAmplificationRate(firstStage, Number(raw))
    if (nextFailures !== null) setFailuresState(String(nextFailures))
  }

  function commitRateText(): void {
    setRateInput(null)
  }

  return {
    currentLevel,
    targetLevel,
    failures,
    rateText,
    setCurrentLevel,
    setTargetLevel,
    setFailures,
    setRateText,
    commitRateText,
    levelAfter: targetLevel,
    priceText,
    setPriceText: (level, raw) =>
      setPriceInputs((prev) => ({ ...prev, [level]: formatMesoInput(raw) })),
    canRegister,
    registerPrice,
    registering,
    dropLoaded,
    result,
    missingPrice: result?.stages.some((stage) => !etherPrices[stage.level]) ?? false,
    reset: () => {
      setCurrent(0)
      setTarget(4)
      setFailuresState('')
      setRateInput(null)
      setPriceInputs({})
    }
  }
}
