/** 칸 껍데기 (장비·칭호·캐시 장비·뷰티 공통): 채워지면 아이콘, 비면 점선 칸에 이름 */
export default function SlotFrame({
  label,
  icon,
  content,
  hoverTitle,
  borderColor,
  badge,
  selected,
  loading,
  onClick
}: {
  label: string
  icon: { src: string; alt: string } | null
  /** 아이콘 주소가 없는 칸(헤어·성형·피부)에 대신 그릴 것 — 있으면 채워진 칸 */
  content?: React.ReactNode
  hoverTitle?: string
  borderColor?: string
  badge?: React.ReactNode
  selected: boolean
  loading: boolean
  onClick: () => void
}): React.JSX.Element {
  const filled = Boolean(icon || content)
  return (
    // 별 뱃지가 칸 아래로 6px 나오므로 이름과 그만큼 띄운다
    <div className="flex flex-col items-center gap-2">
      <button
        type="button"
        disabled={!filled}
        title={hoverTitle}
        onClick={() => filled && onClick()}
        className={`relative flex h-14 w-14 items-center justify-center rounded-xl border-2 transition ${
          filled
            ? 'cursor-pointer border-gray-300 bg-gray-100 hover:scale-105 dark:border-gray-600 dark:bg-gray-700/50'
            : loading
              ? 'animate-pulse border-transparent bg-gray-200 dark:bg-gray-700/60'
              : 'border-dashed border-gray-200 bg-gray-50 dark:border-gray-700 dark:bg-gray-800/50'
        } ${selected ? 'ring-2 ring-blue-500 ring-offset-2 dark:ring-offset-gray-800' : ''}`}
        style={filled && borderColor ? { borderColor } : undefined}
      >
        {badge}
        {content ? (
          content
        ) : icon ? (
          <img
            src={icon.src}
            alt={icon.alt}
            className="h-10 w-10 object-contain"
            onError={(e) => {
              ;(e.target as HTMLImageElement).style.display = 'none'
            }}
          />
        ) : (
          !loading && (
            <span className="px-1 text-center text-[10px] leading-tight text-gray-300 dark:text-gray-600">
              {label}
            </span>
          )
        )}
      </button>
      <span className="whitespace-nowrap text-[10px] leading-none text-gray-400 dark:text-gray-500">
        {label}
      </span>
    </div>
  )
}
