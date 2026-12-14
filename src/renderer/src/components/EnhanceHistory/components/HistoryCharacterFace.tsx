import { useCharacterStore } from '../../../stores/characterStore'
import CharacterFace from '../../Common/CharacterFace'

/** 강화 기록의 캐릭터 이름으로 찾은 얼굴 (등록하지 않은 캐릭터는 사람 아이콘) */
export default function HistoryCharacterFace({
  characterName,
  className = 'h-5 w-5 rounded-md'
}: {
  characterName: string
  className?: string
}): React.JSX.Element {
  const avatarUrl = useCharacterStore(
    (state) => state.characters.find((character) => character.name === characterName)?.avatarUrl
  )
  return <CharacterFace avatarUrl={avatarUrl} iconSize={12} className={className} />
}
