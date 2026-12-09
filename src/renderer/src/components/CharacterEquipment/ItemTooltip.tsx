import type { EquipItem } from './types'
import {
  POTENTIAL_GRADE_COLOR,
  POTENTIAL_GRADE_LETTER,
  STAT_ROWS,
  compactOptions,
  getCuttableCount,
  getExceptionalLines,
  getSoulOptionText,
  getSoulName,
  getSoulPrefix,
  getStatBreakdown,
  isSoulActive,
  toNumber
} from './lib/equipment'

const COLOR = {
  text: '#ffffff',
  muted: '#a8a8b3',
  enhanced: '#66ffff',
  starforce: '#ffcc00',
  starforceScroll: '#6ec6ff',
  scroll: '#aaaaff',
  add: '#ccff00',
  exceptional: '#ff5c5c',
  soulName: '#ccff00',
  highlight: '#ffcc33'
} as const

const MAX_STARFORCE = 30

function Divider(): React.JSX.Element {
  return <div className="my-2.5 border-t border-dashed border-white/25" />
}

function StarRows({ count, color }: { count: number; color: string }): React.JSX.Element {
  return (
    <div className="flex flex-col items-center gap-0.5">
      {[0, 15].map((rowStart) => (
        <div key={rowStart} className="flex gap-2">
          {[0, 5, 10].map((groupOffset) => (
            <div key={groupOffset} className="flex gap-px">
              {Array.from({ length: 5 }, (_, index) => {
                const filled = rowStart + groupOffset + index < count
                return (
                  <svg key={index} width="13" height="13" viewBox="0 0 24 24">
                    <polygon
                      points="12,2 15.09,8.26 22,9.27 17,14.14 18.18,21.02 12,17.77 5.82,21.02 7,14.14 2,9.27 8.91,8.26"
                      fill={filled ? color : 'transparent'}
                      stroke={filled ? color : '#6b6b78'}
                      strokeWidth="2"
                      strokeLinejoin="round"
                    />
                  </svg>
                )
              })}
            </div>
          ))}
        </div>
      ))}
    </div>
  )
}

function GradeBadge({ grade }: { grade: string }): React.JSX.Element {
  return (
    <span
      className="inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-[3px] text-[10px] font-black leading-none text-black"
      style={{ background: POTENTIAL_GRADE_COLOR[grade] ?? '#9ca3af' }}
    >
      {POTENTIAL_GRADE_LETTER[grade] ?? '?'}
    </span>
  )
}

function PotentialSection({
  grade,
  title,
  suffix,
  options,
  sealed
}: {
  grade: string
  title: string
  suffix?: string
  options: string[]
  sealed?: boolean
}): React.JSX.Element {
  return (
    <div>
      <p
        className="mb-1 flex items-center gap-1.5 font-bold"
        style={{ color: POTENTIAL_GRADE_COLOR[grade] ?? COLOR.text }}
      >
        <GradeBadge grade={grade} />
        {title}
        {suffix && <span style={{ color: COLOR.text }}>{suffix}</span>}
      </p>
      {sealed ? (
        <p style={{ color: COLOR.muted }}>봉인된 잠재능력</p>
      ) : (
        options.map((option, index) => (
          <p key={index} style={{ color: COLOR.text }}>
            {option}
          </p>
        ))
      )}
    </div>
  )
}

function StatLines({ item }: { item: EquipItem }): React.JSX.Element {
  return (
    <>
      {STAT_ROWS.map(({ key, label, percent }) => {
        const stat = getStatBreakdown(item, key)
        if (stat.total === 0) return null
        const unit = percent ? '%' : ''
        const hasBreakdown = stat.total !== stat.base
        const parts: Array<{ value: number; color: string }> = [
          { value: stat.starforce, color: COLOR.starforce },
          { value: stat.scroll, color: COLOR.scroll },
          { value: stat.add, color: COLOR.add },
          { value: stat.etc, color: COLOR.exceptional }
        ].filter((part) => part.value > 0)
        return (
          <p key={`${key}-${label}`} style={{ color: hasBreakdown ? COLOR.enhanced : COLOR.text }}>
            {label} : +{stat.total}
            {unit}
            {hasBreakdown && parts.length > 0 && (
              <span style={{ color: COLOR.text }}>
                {' ( '}
                {stat.base}
                {unit}
                {parts.map((part, index) => (
                  <span key={index} style={{ color: part.color }}>
                    {' '}
                    +{part.value}
                    {unit}
                  </span>
                ))}
                {' )'}
              </span>
            )}
          </p>
        )
      })}
    </>
  )
}

/** 인게임 아이템 툴팁 스타일의 장비 상세 */
export default function ItemTooltip({
  item,
  reserveRing = null
}: {
  item: EquipItem
  /** 이 반지가 연 예비 특수 반지 칸에 끼운 반지 (리스트레인트·컨티뉴어스 링 4레벨 이상) */
  reserveRing?: EquipItem | null
}): React.JSX.Element {
  const starforce = toNumber(item.starforce)
  const scrollUpgrade = toNumber(item.scroll_upgrade)
  const scrollRemain = toNumber(item.scroll_upgradable_count)
  const scrollResilience = toNumber(item.scroll_resilience_count)
  const cuttable = getCuttableCount(item)
  const grade = item.potential_option_grade
  const gradeColor = grade ? POTENTIAL_GRADE_COLOR[grade] : undefined
  const soulActive = isSoulActive(item)
  const soulPrefix = soulActive ? getSoulPrefix(item.soul_name) : null
  const soulOptionText = getSoulOptionText(item)
  const baseLevel = toNumber(item.item_base_option?.base_equipment_level)
  const levelDecrease = toNumber(item.item_total_option?.equipment_level_decrease)
  const levelIncrease = toNumber(item.equipment_level_increase)
  const specialRingLevel = toNumber(item.special_ring_level)
  const amplifiedGrade = toNumber(item.soul_potential_amplified_grade)
  const exceptionalLines = getExceptionalLines(item)

  const potentialOptions = compactOptions([
    item.potential_option_1,
    item.potential_option_2,
    item.potential_option_3
  ])
  const additionalOptions = compactOptions([
    item.additional_potential_option_1,
    item.additional_potential_option_2,
    item.additional_potential_option_3
  ])
  const soulPotentialOptions = compactOptions([
    item.soul_potential_option_1,
    item.soul_potential_option_2,
    item.soul_potential_option_3
  ])
  const hasPotential = Boolean(item.potential_option_grade)
  const hasAdditional = Boolean(item.additional_potential_option_grade)
  const hasSoul = Boolean(item.soul_name)
  const hasSoulPotential = Boolean(item.soul_potential_grade) && soulPotentialOptions.length > 0

  return (
    <div
      className="w-[320px] rounded-xl border px-4 py-3 text-[13px] leading-relaxed shadow-2xl"
      style={{ background: 'rgba(12, 12, 16, 0.96)', borderColor: '#3a3a44' }}
    >
      {starforce > 0 && (
        <div className="mb-2">
          <StarRows
            count={Math.min(starforce, MAX_STARFORCE)}
            color={item.starforce_scroll_flag === '1' ? COLOR.starforceScroll : COLOR.starforce}
          />
        </div>
      )}

      {/* 이름 */}
      <div className="text-center">
        {soulPrefix && (
          <p className="font-bold" style={{ color: COLOR.soulName }}>
            {soulPrefix}
          </p>
        )}
        <p className="text-base font-bold" style={{ color: COLOR.text }}>
          {item.item_name}
          {scrollUpgrade > 0 && ` (+${scrollUpgrade})`}
          {specialRingLevel > 0 && ` ${specialRingLevel}레벨`}
        </p>
        {grade && <p style={{ color: COLOR.muted }}>({grade} 아이템)</p>}
        {item.date_expire && (
          <p style={{ color: item.date_expire === 'expired' ? COLOR.exceptional : COLOR.muted }}>
            {item.date_expire === 'expired'
              ? '유효 기간 만료'
              : `${item.date_expire.slice(0, 16).replace('T', ' ')}까지 사용 가능`}
          </p>
        )}
      </div>

      <Divider />

      {/* 아이콘 + 착용 레벨 */}
      <div className="flex items-center gap-3">
        <div
          className="flex h-[72px] w-[72px] shrink-0 items-center justify-center rounded-xl border-2 bg-white"
          style={{ borderColor: gradeColor ?? '#6b6b78' }}
        >
          <img src={item.item_icon} alt={item.item_name} className="h-12 w-12 object-contain" />
        </div>
        <div className="min-w-0 text-xs" style={{ color: COLOR.muted }}>
          {baseLevel > 0 && (
            <p>
              착용 레벨 :{' '}
              <span style={{ color: COLOR.text }}>{baseLevel + levelIncrease - levelDecrease}</span>
              {levelDecrease > 0 && <span style={{ color: COLOR.add }}> (-{levelDecrease})</span>}
              {levelIncrease > 0 && (
                <span style={{ color: COLOR.exceptional }}> (+{levelIncrease})</span>
              )}
            </p>
          )}
          {item.item_shape_name && item.item_shape_name !== item.item_name && (
            <p className="truncate" title={item.item_shape_name}>
              외형 : <span style={{ color: COLOR.text }}>{item.item_shape_name}</span>
            </p>
          )}
          {toNumber(item.growth_level) > 0 && (
            <p>
              성장 레벨 : <span style={{ color: COLOR.text }}>{item.growth_level}</span>
            </p>
          )}
        </div>
      </div>

      {/* 분류 · 스탯 */}
      <div className="mt-3">
        <p style={{ color: COLOR.text }}>
          {/* 무기는 세부 종류(튜너 등) 대신 인게임처럼 '무기'로 표기한다 */}
          장비분류 :{' '}
          {item.item_equipment_slot === '무기'
            ? '무기'
            : item.item_equipment_part || item.item_equipment_slot}
        </p>
        <StatLines item={item} />
        {(scrollRemain > 0 || scrollResilience > 0) && (
          <p style={{ color: COLOR.text }}>
            업그레이드 가능 횟수 : {scrollRemain}
            {scrollResilience > 0 && (
              <span style={{ color: COLOR.highlight }}> (복구 가능 횟수 : {scrollResilience})</span>
            )}
          </p>
        )}
        {item.golden_hammer_flag === '1' && (
          <p style={{ color: COLOR.highlight }}>황금망치 제련 적용</p>
        )}
        {cuttable !== null && (
          <p style={{ color: COLOR.highlight }}>가위 사용 가능 횟수 : {cuttable} 회</p>
        )}
      </div>

      {(hasPotential || hasAdditional) && (
        <>
          <Divider />
          <div className="space-y-2">
            {hasPotential && (
              <PotentialSection
                grade={item.potential_option_grade as string}
                title="잠재옵션"
                options={potentialOptions}
                sealed={item.potential_option_flag === 'true'}
              />
            )}
            {hasAdditional && (
              <PotentialSection
                grade={item.additional_potential_option_grade as string}
                title="에디셔널 잠재옵션"
                options={additionalOptions}
                sealed={item.additional_potential_option_flag === 'true'}
              />
            )}
          </div>
        </>
      )}

      {(hasSoul || hasSoulPotential) && (
        <>
          <Divider />
          <div className="space-y-2">
            {hasSoul && (
              <div>
                <p className="font-bold" style={{ color: COLOR.highlight }}>
                  {getSoulName(item.soul_name)} 적용
                  {!soulActive && <span style={{ color: COLOR.muted }}> (비활성)</span>}
                </p>
                {soulOptionText && (
                  <p style={{ color: soulActive ? COLOR.text : COLOR.muted }}>{soulOptionText}</p>
                )}
              </div>
            )}
            {hasSoulPotential && (
              <PotentialSection
                grade={item.soul_potential_grade as string}
                title="소울 잠재옵션"
                suffix={amplifiedGrade > 0 ? ` (증폭 ${amplifiedGrade}단계)` : undefined}
                options={soulPotentialOptions}
              />
            )}
          </div>
        </>
      )}

      {exceptionalLines.length > 0 && (
        <>
          <Divider />
          <p
            className="mb-1 flex items-center gap-1.5 font-bold"
            style={{ color: COLOR.exceptional }}
          >
            <span className="rounded-full bg-[#e02424] px-1.5 text-[10px] font-black leading-4 text-white">
              EX
            </span>
            익셉셔널
          </p>
          {exceptionalLines.map((line) => (
            <p key={line} style={{ color: COLOR.text }}>
              {line}
            </p>
          ))}
        </>
      )}

      {reserveRing && (
        <>
          <Divider />
          <div data-reserve-ring>
            <p className="mb-1.5 font-bold" style={{ color: COLOR.highlight }}>
              예비 특수 반지
            </p>
            <div className="flex items-center gap-2.5">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-[#6b6b78] bg-white">
                <img
                  src={reserveRing.item_icon}
                  alt={reserveRing.item_name}
                  className="h-7 w-7 object-contain"
                />
              </div>
              <p style={{ color: COLOR.text }}>
                {reserveRing.item_name}
                {toNumber(reserveRing.special_ring_level) > 0 &&
                  ` ${toNumber(reserveRing.special_ring_level)}레벨`}
              </p>
            </div>
          </div>
        </>
      )}
    </div>
  )
}
