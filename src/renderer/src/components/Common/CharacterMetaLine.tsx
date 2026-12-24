import React from 'react'
import { cx } from '../../design-system'
import { formatCharacterMeta, type CharacterMeta } from '../../utils/characterMeta'
import WorldIcon from './WorldIcon'

/**
 * 캐릭터 이름 아래 둘째 줄 — `[월드 아이콘] 월드 · 직업 · Lv.N`.
 * 칸이 좁으면 월드·직업부터 말줄임하고 레벨은 자르지 않는다. 받지 못한 항목은 빼고, 모두 없으면 그리지 않는다
 */
export default function CharacterMetaLine({
  character,
  iconSize = 11,
  className
}: {
  character: CharacterMeta
  iconSize?: number
  className?: string
}): React.JSX.Element | null {
  const full = formatCharacterMeta(character)
  if (!full) return null
  const summary = formatCharacterMeta({ ...character, level: null })
  return (
    <span
      data-character-meta
      title={full}
      className={cx('inline-flex max-w-full min-w-0 items-center gap-1', className)}
    >
      {character.worldName && (
        <WorldIcon worldName={character.worldName} size={iconSize} className="shrink-0" />
      )}
      <span className="flex min-w-0">
        {summary && <span className="truncate">{summary}</span>}
        {character.level ? (
          <span className="shrink-0 whitespace-pre tabular-nums">
            {`${summary ? ' · ' : ''}Lv.${character.level}`}
          </span>
        ) : null}
      </span>
    </span>
  )
}
