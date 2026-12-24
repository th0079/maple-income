import React from 'react'
import { User } from 'lucide-react'
import { cx } from '../../design-system'
import { CHARACTER_FACE_CLASS } from '../../utils/characterFace'
import CharacterImage from './CharacterImage'

/** 캐릭터 이미지에서 얼굴만 확대해 보여 주는 칸 (이미지가 없으면 사람 아이콘). 크기·모서리는 className으로 정한다 */
export default function CharacterFace({
  avatarUrl,
  iconSize,
  className
}: {
  avatarUrl?: string | null
  iconSize: number
  className: string
}): React.JSX.Element {
  return (
    <span
      className={cx(
        'flex shrink-0 items-center justify-center overflow-hidden border border-slate-200 bg-white text-gray-400 dark:border-gray-700 dark:bg-gray-900',
        className
      )}
    >
      {avatarUrl ? (
        <CharacterImage face src={avatarUrl} className={CHARACTER_FACE_CLASS} />
      ) : (
        <User size={iconSize} />
      )}
    </span>
  )
}
