import type { EquipTitle } from './types'
import { formatExpire } from './lib/equipment'

const COLOR = {
  text: '#ffffff',
  muted: '#a8a8b3',
  expired: '#ff5c5c'
} as const

/** 유효 기간 한 줄 — 만료면 빨갛게 */
function ExpireLine({ label, value }: { label: string; value: string | null }): React.JSX.Element {
  const text = formatExpire(value)
  if (!text) return <></>
  return (
    <p style={{ color: text === '만료' ? COLOR.expired : COLOR.muted }}>
      {text === '만료' ? `${label} 만료` : `${label} : ${text}까지`}
    </p>
  )
}

/** 칭호 상세 (아이템 툴팁과 같은 게임 툴팁 모양) — 설명 글은 API가 준 줄바꿈 그대로 */
export default function TitleTooltip({ title }: { title: EquipTitle }): React.JSX.Element {
  return (
    <div
      data-title-tooltip
      className="w-[320px] rounded-xl border px-4 py-3 text-[13px] leading-relaxed shadow-2xl"
      style={{ background: 'rgba(12, 12, 16, 0.96)', borderColor: '#3a3a44' }}
    >
      <p className="text-center text-base font-bold" style={{ color: COLOR.text }}>
        {title.title_name}
      </p>
      <div className="text-center text-xs">
        <ExpireLine label="유효 기간" value={title.date_expire} />
        <ExpireLine label="옵션 유효 기간" value={title.date_option_expire} />
      </div>

      <div className="my-2.5 border-t border-dashed border-white/25" />

      <div className="flex items-start gap-3">
        <div className="flex h-[72px] w-[72px] shrink-0 items-center justify-center rounded-xl border-2 border-[#6b6b78] bg-white">
          {title.title_icon && (
            <img
              src={title.title_icon}
              alt={title.title_name ?? ''}
              className="h-12 w-12 object-contain"
            />
          )}
        </div>
        <div className="min-w-0 text-xs" style={{ color: COLOR.muted }}>
          {title.title_shape_name && title.title_shape_name !== title.title_name && (
            <p className="truncate" title={title.title_shape_name}>
              외형 : <span style={{ color: COLOR.text }}>{title.title_shape_name}</span>
            </p>
          )}
        </div>
      </div>

      {title.title_description && (
        <>
          <div className="my-2.5 border-t border-dashed border-white/25" />
          <p className="whitespace-pre-line" style={{ color: COLOR.text }}>
            {title.title_description.trim()}
          </p>
        </>
      )}
    </div>
  )
}
