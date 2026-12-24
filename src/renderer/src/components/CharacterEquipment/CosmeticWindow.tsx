import { useState } from 'react'
import type { ZeroLook } from '@shared/types'
import { Palette, Scissors, Shirt, Smile } from 'lucide-react'
import CharacterImage from '../Common/CharacterImage'
import SlotFrame from './SlotFrame'
import ExpireSlotBadge from './ExpireSlotBadge'
import type { BeautyHairOrFace, BeautySkin } from './cosmeticTypes'
import { beautyColorText, expireBadge, prismLines, type PrismInfo } from './lib/cosmetic'

/** 칸에 넣을 캐시 장비 한 개 (캐릭터 캐시 장비·안드로이드 캐시 장비 공통) */
export interface CosmeticSlotItem {
  slot: string
  name: string
  icon: string | null
  label?: string | null
  options: string[]
  dateExpire: string | null
  /** 옵션 유효 기간 (아이템 기간과 따로, 'expired'면 만료, null이면 무제한) */
  optionExpire?: string | null
  description?: string | null
  /** 적용된 컬러링 프리즘 (없으면 null) */
  coloringPrism?: PrismInfo | null
  /** 적용된 무기 이펙트 프리즘 (없으면 null) */
  effectPrism?: PrismInfo | null
}

export interface CosmeticBeauty {
  hair: BeautyHairOrFace | null | undefined
  face: BeautyHairOrFace | null | undefined
  skin: BeautySkin | null | undefined
}

type BeautyKey = 'hair' | 'face' | 'skin'

/**
 * 게임 코디·안드로이드 창 배치 (7열 — 가운데 3열×4행은 캐릭터 그림, 그 아래 헤어·성형·피부).
 * 착용 장비 창과 같은 칸 크기를 쓴다
 */
const LAYOUT: (string | null)[][] = [
  ['반지4', '얼굴장식', null, null, null, '모자', '망토'],
  ['반지3', '눈장식', null, null, null, '상의', '장갑'],
  ['반지2', '귀고리', null, null, null, '하의', '신발'],
  ['반지1', null, null, null, null, '무기', '보조무기'],
  [null, null, 'beauty:hair', 'beauty:face', 'beauty:skin', null, null]
]
const LAYOUT_SLOTS = new Set(LAYOUT.flat().filter((slot): slot is string => slot !== null))

const SLOT_LABELS: Record<string, string> = {
  'beauty:hair': '헤어',
  'beauty:face': '성형',
  'beauty:skin': '피부'
}

const BEAUTY: Record<BeautyKey, { label: string; Icon: typeof Scissors }> = {
  hair: { label: '헤어', Icon: Scissors },
  face: { label: '성형', Icon: Smile },
  skin: { label: '피부', Icon: Palette }
}

function beautyName(beauty: CosmeticBeauty, key: BeautyKey): string | null {
  if (key === 'hair') return beauty.hair?.hair_name ?? null
  if (key === 'face') return beauty.face?.face_name ?? null
  return beauty.skin?.skin_name ?? null
}

const TOOLTIP_STYLE = { background: 'rgba(12, 12, 16, 0.96)', borderColor: '#3a3a44' }
const MUTED = '#a8a8b3'
/** 프리즘 표시용 무지개 (게임 색이라 테마를 따르지 않는다) */
const PRISM_GRADIENT =
  'conic-gradient(#ff5c5c, #ffb84d, #f5e663, #5ce07a, #4db8ff, #8a6cff, #ff5cc8, #ff5c5c)'

function PrismSection({
  title,
  prism
}: {
  title: string
  prism: PrismInfo | null | undefined
}): React.JSX.Element | null {
  if (!prism) return null
  return (
    <>
      <div className="my-2.5 border-t border-dashed border-white/25" />
      <p data-prism-detail={title} className="flex items-center gap-1.5 font-semibold">
        <span
          aria-hidden
          className="inline-block h-2.5 w-2.5 rounded-full"
          style={{ background: PRISM_GRADIENT }}
        />
        {title}
      </p>
      {prismLines(prism).map((line) => (
        <p key={line} className="text-xs" style={{ color: MUTED }}>
          {line}
        </p>
      ))}
    </>
  )
}

/** 프리즘이 적용된 칸의 오른쪽 위 무지개 점 */
function PrismSlotDot({ item }: { item: CosmeticSlotItem }): React.JSX.Element | null {
  if (!item.coloringPrism && !item.effectPrism) return null
  const title = [item.coloringPrism && '컬러링 프리즘', item.effectPrism && '이펙트 프리즘']
    .filter(Boolean)
    .join(' · ')
  return (
    <span
      data-prism-dot
      title={title}
      className="absolute -top-1 -right-1 z-10 h-3 w-3 rounded-full shadow ring-2 ring-white dark:ring-gray-800"
      style={{ background: PRISM_GRADIENT }}
    />
  )
}

/** 고른 칸 상세 (아이템 툴팁과 같은 게임 툴팁 모양) */
export function ItemDetail({ item }: { item: CosmeticSlotItem }): React.JSX.Element {
  const badge = expireBadge(item.dateExpire)
  const optionBadge = expireBadge(item.optionExpire)
  return (
    <div
      data-cosmetic-detail
      className="w-[320px] rounded-xl border px-4 py-3 text-[13px] leading-relaxed text-white shadow-2xl"
      style={TOOLTIP_STYLE}
    >
      <p className="text-center text-base font-bold">{item.name}</p>
      {item.label && (
        <p className="text-center text-xs font-semibold text-violet-300">{item.label}</p>
      )}
      {badge && (
        <p className="text-center text-xs" style={{ color: badge.expired ? '#ff5c5c' : MUTED }}>
          {badge.expired
            ? '유효 기간 만료'
            : `${item.dateExpire?.slice(0, 16).replace('T', ' ')}까지 (${badge.text})`}
        </p>
      )}
      <div className="my-2.5 border-t border-dashed border-white/25" />
      <div className="flex items-center gap-3">
        <div className="flex h-[72px] w-[72px] shrink-0 items-center justify-center rounded-xl border-2 border-[#6b6b78] bg-white">
          {item.icon && (
            <img src={item.icon} alt={item.name} className="h-12 w-12 object-contain" />
          )}
        </div>
        <p className="text-xs" style={{ color: MUTED }}>
          장비분류 : <span className="text-white">{item.slot}</span>
        </p>
      </div>
      {(item.options.length > 0 || optionBadge) && (
        <>
          <div className="my-2.5 border-t border-dashed border-white/25" />
          {item.options.map((option) => (
            <p key={option}>{option}</p>
          ))}
          {optionBadge && (
            <p
              data-option-expire
              className="text-xs"
              style={{ color: optionBadge.expired ? '#ff5c5c' : MUTED }}
            >
              {optionBadge.expired
                ? '옵션 유효 기간 만료'
                : `옵션 유효 기간 : ${item.optionExpire?.slice(0, 16).replace('T', ' ')}까지 (${optionBadge.text})`}
            </p>
          )}
        </>
      )}
      <PrismSection title="컬러링 프리즘" prism={item.coloringPrism} />
      <PrismSection title="이펙트 프리즘" prism={item.effectPrism} />
      {item.description && (
        <>
          <div className="my-2.5 border-t border-dashed border-white/25" />
          <p className="whitespace-pre-line" style={{ color: MUTED }}>
            {item.description.trim()}
          </p>
        </>
      )}
    </div>
  )
}

function BeautyDetail({
  beauty,
  beautyKey
}: {
  beauty: CosmeticBeauty
  beautyKey: BeautyKey
}): React.JSX.Element {
  const color = beautyKey === 'skin' ? null : beautyColorText(beauty[beautyKey] as BeautyHairOrFace)
  return (
    <div
      data-cosmetic-detail
      className="w-[320px] rounded-xl border px-4 py-3 text-center text-[13px] leading-relaxed text-white shadow-2xl"
      style={TOOLTIP_STYLE}
    >
      <p className="text-xs" style={{ color: MUTED }}>
        {BEAUTY[beautyKey].label}
      </p>
      <p className="text-base font-bold">{beautyName(beauty, beautyKey)}</p>
      {color && <p style={{ color: MUTED }}>{color}</p>}
    </div>
  )
}

/**
 * 캐시 장비·헤어·성형·피부를 게임 창처럼 칸에 끼워 보여 주고, 칸을 누르면 오른쪽에 상세.
 * 배치에 없는 부위의 캐시 장비는 창 아래 줄에 따로 놓는다
 */
export default function CosmeticWindow({
  status,
  headerAction,
  items,
  beauty,
  center
}: {
  status: React.ReactNode
  headerAction?: React.ReactNode
  items: readonly CosmeticSlotItem[]
  beauty: CosmeticBeauty
  /** 가운데 그림: 캐릭터 그림은 칸을 채워 확대(scale), 아이콘(안드로이드)은 작게 가운데 */
  center: {
    image: string | null
    look?: ZeroLook | null
    name: string
    scale?: number
    icon?: boolean
  }
}): React.JSX.Element {
  const [selected, setSelected] = useState<string | null>(null)
  const bySlot = new Map(items.map((item) => [item.slot, item]))
  const others = items.filter((item) => !LAYOUT_SLOTS.has(item.slot))
  const selectedItem =
    selected && !selected.startsWith('beauty:')
      ? (bySlot.get(selected) ?? others.find((item) => `other:${item.name}` === selected))
      : undefined
  const selectedBeauty = selected?.startsWith('beauty:')
    ? (selected.slice('beauty:'.length) as BeautyKey)
    : null
  const toggle = (key: string): void => setSelected((prev) => (prev === key ? null : key))

  const itemCell = (
    key: string,
    item: CosmeticSlotItem | undefined,
    label: string
  ): React.JSX.Element => {
    const badge = item ? expireBadge(item.dateExpire) : null
    return (
      <SlotFrame
        label={label}
        icon={item ? { src: item.icon ?? '', alt: item.name } : null}
        hoverTitle={item && badge ? `${item.name} · ${badge.text}` : item?.name}
        borderColor={badge?.expired ? '#ff5c5caa' : undefined}
        badge={
          item && (
            <>
              <ExpireSlotBadge value={item.dateExpire} position="bottom-right" />
              <ExpireSlotBadge value={item.optionExpire} position="top-left" kind="option" />
              <PrismSlotDot item={item} />
            </>
          )
        }
        selected={selected === key}
        loading={false}
        onClick={() => toggle(key)}
      />
    )
  }

  return (
    <div className="flex flex-wrap items-start justify-center gap-6">
      <div className="flex-shrink-0 rounded-2xl border border-gray-200 bg-white p-4 dark:border-gray-700 dark:bg-gray-800">
        {/* 탭이 많아도 창이 넓어지지 않게 칸 영역 폭(56px × 7 + 간격)에서 줄을 바꾼다 */}
        <div className="mb-4 flex min-h-8 max-w-[452px] flex-wrap items-center justify-between gap-x-3 gap-y-2">
          <p className="text-xs text-gray-400 dark:text-gray-500">{status}</p>
          {headerAction}
        </div>
        <div
          style={{
            display: 'inline-grid',
            gridTemplateColumns: 'repeat(7, 56px)',
            gridTemplateRows: 'repeat(5, 76px)',
            gap: '10px'
          }}
        >
          {/* 가운데 그림: 열 3~5, 행 1~4 */}
          <div
            className="relative flex items-center justify-center overflow-hidden rounded-xl border border-gray-200 bg-gray-100 dark:border-gray-600 dark:bg-gray-700/50"
            style={{ gridColumn: '3 / 6', gridRow: '1 / 5' }}
          >
            {center.image && center.icon ? (
              <img
                src={center.image}
                alt={center.name}
                className="h-16 w-16 object-contain [image-rendering:pixelated]"
              />
            ) : center.image ? (
              <CharacterImage
                src={center.image}
                look={center.look}
                alt={center.name}
                className="h-full w-full object-contain"
                style={{
                  transform: `scale(${center.scale ?? 1})`,
                  transformOrigin: 'center center'
                }}
              />
            ) : (
              <Shirt size={32} className="text-gray-300 dark:text-gray-600" />
            )}
            <span className="absolute bottom-2 left-1/2 max-w-[90%] -translate-x-1/2 truncate rounded-full bg-black/55 px-2.5 py-0.5 text-[11px] font-semibold text-white">
              {center.name}
            </span>
          </div>

          {LAYOUT.map((row, rowIndex) =>
            row.map((slot, colIndex) => {
              if (slot === null) return null
              const label = SLOT_LABELS[slot] ?? slot
              let cell: React.JSX.Element
              if (slot.startsWith('beauty:')) {
                const key = slot.slice('beauty:'.length) as BeautyKey
                const name = beautyName(beauty, key)
                const { Icon } = BEAUTY[key]
                cell = (
                  <SlotFrame
                    label={label}
                    icon={null}
                    content={
                      name ? (
                        <Icon size={22} className="text-gray-500 dark:text-gray-300" />
                      ) : undefined
                    }
                    hoverTitle={name ?? undefined}
                    selected={selected === slot}
                    loading={false}
                    onClick={() => toggle(slot)}
                  />
                )
              } else {
                cell = itemCell(slot, bySlot.get(slot), label)
              }
              return (
                <div
                  key={slot}
                  data-cosmetic-slot={slot}
                  style={{ gridColumn: colIndex + 1, gridRow: rowIndex + 1 }}
                >
                  {cell}
                </div>
              )
            })
          )}
        </div>
        {others.length > 0 && (
          <div className="mt-4 flex flex-wrap gap-[10px]">
            {others.map((item) => (
              <div key={`other:${item.name}`} data-cosmetic-slot={item.slot}>
                {itemCell(`other:${item.name}`, item, item.slot)}
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="sticky top-6 flex-shrink-0">
        {selectedItem ? (
          <ItemDetail item={selectedItem} />
        ) : selectedBeauty ? (
          <BeautyDetail beauty={beauty} beautyKey={selectedBeauty} />
        ) : (
          <div className="flex h-[420px] w-[320px] flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-gray-200 text-center text-sm text-gray-400 dark:border-gray-700 dark:text-gray-500">
            <Shirt size={28} className="opacity-40" />
            <p>칸을 클릭하면 정보가 표시됩니다.</p>
          </div>
        )}
      </div>
    </div>
  )
}
