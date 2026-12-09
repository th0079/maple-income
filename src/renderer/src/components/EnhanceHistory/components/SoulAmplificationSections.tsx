import { Button } from '../../../design-system'
import KoreanAmountHint from '../../Common/KoreanAmountHint'
import { decimalOnly, digitsOnly } from '../lib/calculatorInput'
import { SOUL_AMPLIFICATION_STAGES, formatAmplificationRatePercent } from '../lib/soulAmplification'
import { SOUL_CURRENT_LEVELS, type SoulAmplificationState } from '../hooks/useSoulAmplification'
import { Chip, Field, INPUT_CLASS, Section } from './calculatorCommon'

/** 소울 기댓값 계산의 증폭 입력 (증폭 단계·실패 횟수·소울 에테르 시세) */
export default function SoulAmplificationSections({
  amplification,
  onManualChange
}: {
  amplification: SoulAmplificationState
  /** 단계를 직접 바꾸면 장비창에서 고른 장비 표시를 지운다 */
  onManualChange: () => void
}): React.JSX.Element {
  const amp = amplification
  const firstStage =
    amp.targetLevel > amp.currentLevel
      ? SOUL_AMPLIFICATION_STAGES.find((stage) => stage.level === amp.currentLevel + 1)
      : undefined

  return (
    <>
      <Section title="증폭">
        <Field label="현재">
          {SOUL_CURRENT_LEVELS.map((level) => (
            <Chip
              key={level}
              active={amp.currentLevel === level}
              onClick={() => {
                onManualChange()
                amp.setCurrentLevel(level)
              }}
            >
              {level === 0 ? '증폭 전' : `${level}단계`}
            </Chip>
          ))}
        </Field>
        <Field label="목표">
          {SOUL_AMPLIFICATION_STAGES.map((stage) => (
            <Chip
              key={stage.level}
              active={amp.targetLevel === stage.level}
              disabled={stage.level < amp.currentLevel}
              onClick={() => amp.setTargetLevel(stage.level)}
            >
              {stage.level}단계
            </Chip>
          ))}
        </Field>
        {firstStage && (
          <Field label="실패 횟수">
            <div className="flex flex-wrap items-center gap-3">
              <span className="relative w-28">
                <input
                  value={amp.failures}
                  onChange={(event) => amp.setFailures(digitsOnly(event.target.value, 2))}
                  inputMode="numeric"
                  placeholder="0"
                  aria-label={`${firstStage.level}단계 증폭 실패 횟수`}
                  data-soul-failures
                  className={`${INPUT_CLASS} pr-14 text-right`}
                />
                <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-xs text-gray-400">
                  / {firstStage.guaranteeFailures}회
                </span>
              </span>
              <label className="flex items-center gap-2 text-xs font-semibold text-gray-500 dark:text-gray-400">
                <span>현재 성공률</span>
                <span className="relative w-24">
                  <input
                    value={amp.rateText}
                    onChange={(event) => amp.setRateText(decimalOnly(event.target.value, 5))}
                    onBlur={amp.commitRateText}
                    inputMode="decimal"
                    placeholder={formatAmplificationRatePercent(firstStage.baseRate)}
                    aria-label={`${firstStage.level}단계 현재 성공률`}
                    data-soul-success-rate
                    className={`${INPUT_CLASS} pr-7 text-right`}
                  />
                  <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-xs text-gray-400">
                    %
                  </span>
                </span>
              </label>
            </div>
          </Field>
        )}
      </Section>

      <Section title="소울 에테르 시세">
        {/* 입력란 아래 조/억/만 표시가 다음 줄 이름·칸 테두리에 닿지 않게 줄 사이와 아래에 여백을 둔다 */}
        <div className="grid grid-cols-1 gap-x-3 gap-y-7 pb-4 sm:grid-cols-2">
          {SOUL_AMPLIFICATION_STAGES.map((stage) => (
            <label
              key={stage.level}
              className="flex flex-col gap-1 text-xs font-semibold text-gray-500 dark:text-gray-400"
            >
              {stage.etherName}
              <span className="flex items-center gap-1.5">
                <span className="relative min-w-0 flex-1">
                  <input
                    value={amp.priceText(stage.level)}
                    onChange={(event) => amp.setPriceText(stage.level, event.target.value)}
                    inputMode="numeric"
                    placeholder="0"
                    data-soul-ether-price={stage.level}
                    className={`${INPUT_CLASS} text-right`}
                  />
                  {/* 입력란이 좁아 글자 폭만큼 넓혀 왼쪽으로 늘린다 (말줄임 없이) */}
                  <KoreanAmountHint value={amp.priceText(stage.level)} className="w-max" />
                </span>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={
                    !amp.dropLoaded || amp.registering !== null || !amp.canRegister(stage.level)
                  }
                  onClick={() => void amp.registerPrice(stage.level)}
                  data-soul-ether-register={stage.level}
                >
                  등록
                </Button>
              </span>
            </label>
          ))}
        </div>
      </Section>
    </>
  )
}
