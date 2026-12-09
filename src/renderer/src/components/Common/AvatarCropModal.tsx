import React, { useEffect, useRef, useState } from 'react'
import { ImagePlus, X, ZoomIn } from 'lucide-react'
import {
  clampOffset,
  cropToAvatarDataUrl,
  getCoverScale,
  loadImage,
  type CropTransform
} from '../../utils/avatar'
import { Button, IconButton } from '../../design-system'
import { userErrorMessage } from '../../utils/ipcErrorMessage'

const FRAME_SIZE = 260
const MIN_SCALE = 1
const MAX_SCALE = 4

/**
 * 프로필 이미지 자르기 모달
 * - 드래그로 위치, 슬라이더/휠로 확대 배율을 정한 뒤 보이는 영역 그대로 저장한다
 */
export default function AvatarCropModal({
  imageDataUrl,
  onCancel,
  onConfirm
}: {
  imageDataUrl: string
  onCancel: () => void
  onConfirm: (avatarDataUrl: string) => void
}): React.JSX.Element {
  const [image, setImage] = useState<HTMLImageElement | null>(null)
  const [error, setError] = useState('')
  const [scale, setScale] = useState(1)
  const [offset, setOffset] = useState({ x: 0, y: 0 })
  const dragRef = useRef<{
    startX: number
    startY: number
    originX: number
    originY: number
  } | null>(null)

  useEffect(() => {
    let cancelled = false
    loadImage(imageDataUrl)
      .then((loaded) => {
        if (cancelled) return
        setImage(loaded)
        setScale(1)
        setOffset({ x: 0, y: 0 })
      })
      .catch((err: Error) => {
        if (!cancelled) setError(userErrorMessage(err, '이미지를 불러오지 못했습니다.'))
      })
    return () => {
      cancelled = true
    }
  }, [imageDataUrl])

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') onCancel()
    }
    document.addEventListener('keydown', handleKeyDown)
    return () => document.removeEventListener('keydown', handleKeyDown)
  }, [onCancel])

  function applyScale(nextScale: number): void {
    if (!image) return
    const clampedScale = Math.min(MAX_SCALE, Math.max(MIN_SCALE, nextScale))
    setScale(clampedScale)
    setOffset((prev) => clampOffset(image, FRAME_SIZE, clampedScale, prev))
  }

  function handlePointerDown(event: React.PointerEvent<HTMLDivElement>): void {
    if (!image) return
    event.currentTarget.setPointerCapture(event.pointerId)
    dragRef.current = {
      startX: event.clientX,
      startY: event.clientY,
      originX: offset.x,
      originY: offset.y
    }
  }

  function handlePointerMove(event: React.PointerEvent<HTMLDivElement>): void {
    const drag = dragRef.current
    if (!drag || !image) return
    const next = {
      x: drag.originX + (event.clientX - drag.startX),
      y: drag.originY + (event.clientY - drag.startY)
    }
    setOffset(clampOffset(image, FRAME_SIZE, scale, next))
  }

  function handlePointerUp(event: React.PointerEvent<HTMLDivElement>): void {
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId)
    }
    dragRef.current = null
  }

  function handleWheel(event: React.WheelEvent<HTMLDivElement>): void {
    applyScale(scale + (event.deltaY < 0 ? 0.15 : -0.15))
  }

  function handleConfirm(): void {
    if (!image) return
    const transform: CropTransform = {
      frameSize: FRAME_SIZE,
      scale,
      offsetX: offset.x,
      offsetY: offset.y
    }
    try {
      onConfirm(cropToAvatarDataUrl(image, transform))
    } catch (err) {
      setError(userErrorMessage(err, '이미지를 저장하지 못했습니다.'))
    }
  }

  const drawScale = image ? getCoverScale(image, FRAME_SIZE) * scale : 1

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
      <div className="w-full max-w-sm rounded-2xl border border-slate-700/70 bg-slate-900/95 p-5 shadow-2xl">
        <div className="mb-4 flex items-center justify-between">
          <h3 className="flex items-center gap-2 text-sm font-bold text-slate-100">
            <ImagePlus size={16} className="text-cyan-400" />
            프로필 이미지 자르기
          </h3>
          <IconButton
            icon={X}
            tone="dark"
            size="xs"
            iconSize={16}
            aria-label="닫기"
            onClick={onCancel}
          />
        </div>

        {error ? (
          <p className="py-8 text-center text-xs text-rose-400">{error}</p>
        ) : (
          <>
            <div
              className="relative mx-auto touch-none overflow-hidden rounded-xl bg-slate-950"
              style={{ width: FRAME_SIZE, height: FRAME_SIZE, cursor: image ? 'grab' : 'default' }}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerCancel={handlePointerUp}
              onWheel={handleWheel}
            >
              {image && (
                <img
                  src={imageDataUrl}
                  alt=""
                  draggable={false}
                  className="pointer-events-none absolute left-1/2 top-1/2 max-w-none select-none"
                  style={{
                    width: image.naturalWidth * drawScale,
                    height: image.naturalHeight * drawScale,
                    transform: `translate(calc(-50% + ${offset.x}px), calc(-50% + ${offset.y}px))`
                  }}
                />
              )}
              {/* 프로필 사진은 원형으로 보이므로 원 밖을 어둡게 가려 보일 영역을 안내한다 (저장은 정사각형 그대로) */}
              <div className="pointer-events-none absolute inset-0 rounded-full border-2 border-white/70 shadow-[0_0_0_9999px_rgba(2,6,23,0.55)]" />
            </div>

            <div className="mt-4 flex items-center gap-2">
              <ZoomIn size={14} className="shrink-0 text-slate-400" />
              <input
                type="range"
                min={MIN_SCALE}
                max={MAX_SCALE}
                step={0.01}
                value={scale}
                onChange={(e) => applyScale(Number(e.target.value))}
                className="h-1 flex-1 cursor-pointer accent-cyan-500"
              />
            </div>
            <p className="mt-2 text-[11px] text-slate-400">
              드래그해서 위치를 옮기고, 슬라이더나 마우스 휠로 확대할 수 있습니다.
            </p>

            <div className="mt-4 grid grid-cols-2 gap-2">
              <Button variant="outline" tone="dark" onClick={onCancel}>
                취소
              </Button>
              <Button
                variant="glow"
                tone="cyan"
                weight="bold"
                onClick={handleConfirm}
                disabled={!image}
              >
                이 영역으로 저장
              </Button>
            </div>
          </>
        )}
      </div>
    </div>
  )
}
