/**
 * 프로필 이미지 처리
 * - 선택한 이미지를 정사각형으로 가운데 잘라 128px로 줄이고 data URL(webp)로 만든다
 * - 설정에 그대로 저장되므로 원본을 그대로 두지 않고 반드시 축소한다
 */
export const AVATAR_SIZE = 128
export const AVATAR_MAX_INPUT_BYTES = 10 * 1024 * 1024

/** 선택한 파일을 검증하고 편집용 data URL로 읽는다 */
export async function fileToEditableDataUrl(file: File): Promise<string> {
  if (!file.type.startsWith('image/')) {
    throw new Error('이미지 파일만 선택할 수 있습니다.')
  }
  if (file.size > AVATAR_MAX_INPUT_BYTES) {
    throw new Error('10MB 이하 이미지만 사용할 수 있습니다.')
  }

  // CSP(img-src)가 blob:을 허용하지 않으므로 data URL로 읽어서 사용한다
  return readAsDataUrl(file)
}

export interface CropTransform {
  /** 미리보기 정사각형 한 변의 px 길이 */
  frameSize: number
  /** 정사각형을 가득 채우는 기준 배율에 곱할 확대 배율 */
  scale: number
  /** 정사각형 가운데 기준 이동량 (px, 미리보기 좌표계) */
  offsetX: number
  offsetY: number
}

/** 미리보기에서 보이는 그대로를 AVATAR_SIZE 정사각형으로 잘라 data URL을 만든다 */
export function cropToAvatarDataUrl(image: HTMLImageElement, transform: CropTransform): string {
  const canvas = document.createElement('canvas')
  canvas.width = AVATAR_SIZE
  canvas.height = AVATAR_SIZE
  const context = canvas.getContext('2d')
  if (!context) throw new Error('이미지를 처리할 수 없습니다.')

  const { frameSize, scale, offsetX, offsetY } = transform
  const drawScale = getCoverScale(image, frameSize) * scale
  // 미리보기(frameSize)와 실제 저장 크기(AVATAR_SIZE)의 비율만큼 좌표를 환산한다
  const ratio = AVATAR_SIZE / frameSize
  const drawWidth = image.naturalWidth * drawScale * ratio
  const drawHeight = image.naturalHeight * drawScale * ratio
  const dx = AVATAR_SIZE / 2 + offsetX * ratio - drawWidth / 2
  const dy = AVATAR_SIZE / 2 + offsetY * ratio - drawHeight / 2

  context.imageSmoothingQuality = 'high'
  context.drawImage(image, dx, dy, drawWidth, drawHeight)

  return canvas.toDataURL('image/webp', 0.9)
}

/** 정사각형을 빈틈없이 채우는 기준 배율 */
export function getCoverScale(image: HTMLImageElement, frameSize: number): number {
  return frameSize / Math.min(image.naturalWidth, image.naturalHeight)
}

/** 이미지가 정사각형 밖으로 빠지지 않도록 이동량을 제한한다 */
export function clampOffset(
  image: HTMLImageElement,
  frameSize: number,
  scale: number,
  offset: { x: number; y: number }
): { x: number; y: number } {
  const drawScale = getCoverScale(image, frameSize) * scale
  const maxX = Math.max(0, (image.naturalWidth * drawScale - frameSize) / 2)
  const maxY = Math.max(0, (image.naturalHeight * drawScale - frameSize) / 2)
  return {
    x: Math.min(maxX, Math.max(-maxX, offset.x)),
    y: Math.min(maxY, Math.max(-maxY, offset.y))
  }
}

export function readAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result))
    reader.onerror = () => reject(new Error('파일을 읽지 못했습니다.'))
    reader.readAsDataURL(file)
  })
}

/** crossOrigin: 외부 이미지를 canvas에 그려 내보낼 때 'anonymous' */
export function loadImage(src: string, crossOrigin?: 'anonymous'): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image()
    if (crossOrigin) image.crossOrigin = crossOrigin
    image.onload = () => resolve(image)
    image.onerror = () => reject(new Error('지원하지 않는 이미지 형식입니다.'))
    image.src = src
  })
}
