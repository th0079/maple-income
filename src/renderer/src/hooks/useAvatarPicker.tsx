import React, { useRef, useState } from 'react'
import AvatarCropModal from '../components/Common/AvatarCropModal'
import { fileToEditableDataUrl } from '../utils/avatar'
import { userErrorMessage } from '../utils/ipcErrorMessage'

interface AvatarPickerOptions {
  /** 자르기 창에서 영역을 확정했을 때 (바로 저장할지, 초안에만 둘지는 부른 쪽이 정한다) */
  onPicked: (avatarDataUrl: string) => void
  /** 이미지가 아니거나 너무 커서 쓸 수 없을 때 */
  onError: (message: string) => void
}

interface AvatarPicker {
  /** 파일 선택 창을 연다 */
  openPicker: () => void
  /** 고른 파일을 읽는 중 */
  isReading: boolean
  /** 자르기 창이 열려 있음 (Esc 처리 등에 쓴다) */
  isCropping: boolean
  /** 숨긴 파일 입력과 자르기 창. 부른 쪽 화면에 한 번 렌더링한다 (title이 있는 요소 안에는 두지 않는다) */
  pickerElements: React.JSX.Element
}

/**
 * 프로필 사진 고르기: 파일 선택 → 검증 → AvatarCropModal에서 영역 지정
 * 대시보드(고르면 바로 저장)와 프로필 설정창(초안에 반영)이 함께 쓴다
 */
export function useAvatarPicker({ onPicked, onError }: AvatarPickerOptions): AvatarPicker {
  const inputRef = useRef<HTMLInputElement>(null)
  const [isReading, setIsReading] = useState(false)
  /** 값이 있으면 자르기 창을 띄운다 */
  const [cropImageDataUrl, setCropImageDataUrl] = useState('')

  async function handleFileChange(event: React.ChangeEvent<HTMLInputElement>): Promise<void> {
    const file = event.target.files?.[0]
    // 같은 파일을 다시 선택해도 onChange가 발생하도록 값을 비운다
    event.target.value = ''
    if (!file) return

    setIsReading(true)
    try {
      setCropImageDataUrl(await fileToEditableDataUrl(file))
    } catch (err) {
      onError(userErrorMessage(err, '이미지를 사용할 수 없습니다.'))
    } finally {
      setIsReading(false)
    }
  }

  const pickerElements = (
    <>
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={handleFileChange}
      />
      {cropImageDataUrl && (
        <AvatarCropModal
          imageDataUrl={cropImageDataUrl}
          onCancel={() => setCropImageDataUrl('')}
          onConfirm={(avatarDataUrl) => {
            setCropImageDataUrl('')
            onPicked(avatarDataUrl)
          }}
        />
      )}
    </>
  )

  return {
    openPicker: () => inputRef.current?.click(),
    isReading,
    isCropping: cropImageDataUrl !== '',
    pickerElements
  }
}
