import { app, nativeImage, type NativeImage } from 'electron'
import icon from '../../../resources/icon.png?asset'
import { drawDevBadge } from './devBadge'

/**
 * 창·트레이·알림 아이콘. npm run dev로 켠 앱(설치하지 않은 앱)은 오른쪽 아래에 주황 점을 찍어 설치한 앱과 구별한다.
 * size를 주면 그 크기로 줄인 뒤 점을 찍는다 (작은 트레이 아이콘에서도 점이 보이게)
 */
export function getAppIcon(size?: number): NativeImage {
  const original = nativeImage.createFromPath(icon)
  const image = size ? original.resize({ width: size, height: size, quality: 'best' }) : original
  if (app.isPackaged || image.isEmpty()) return image
  const { width, height } = image.getSize()
  return nativeImage.createFromBitmap(drawDevBadge(image.toBitmap(), width, height), {
    width,
    height
  })
}
