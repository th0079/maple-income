import type React from 'react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { extractImageFromClipboardData } from '../utils/ocr/recognizeWithPreprocess'

/** Subscribes to window-level image paste events while `enabled` is true without blocking text paste. */
export function useWindowImagePaste(
  onImageBlob: (blob: Blob) => void | Promise<void>,
  enabled: boolean
): void {
  const handlerRef = useRef(onImageBlob)
  useEffect(() => {
    handlerRef.current = onImageBlob
  }, [onImageBlob])

  useEffect(() => {
    if (!enabled || typeof window === 'undefined') return
    const onPaste = (event: ClipboardEvent): void => {
      const blob = extractImageFromClipboardData(event.clipboardData)
      if (!blob) return
      event.preventDefault()
      void handlerRef.current(blob)
    }
    window.addEventListener('paste', onPaste)
    return () => window.removeEventListener('paste', onPaste)
  }, [enabled])
}

/** Tracks image file drag-and-drop over a card without child-hover flicker. */
export function useOcrDropZone(
  onImageBlob: (blob: Blob) => void | Promise<void>,
  disabled = false
): {
  isDragOver: boolean
  dropZoneProps: {
    onDragEnter: (event: React.DragEvent) => void
    onDragOver: (event: React.DragEvent) => void
    onDragLeave: (event: React.DragEvent) => void
    onDrop: (event: React.DragEvent) => void
  }
} {
  const [isDragOver, setIsDragOver] = useState(false)
  const dragDepthRef = useRef(0)

  const hasImageFile = (dataTransfer: DataTransfer): boolean => {
    if (Array.from(dataTransfer.types).includes('Files')) return true
    return Array.from(dataTransfer.items ?? []).some(
      (item) => item.kind === 'file' && item.type.startsWith('image/')
    )
  }

  const onDragEnter = useCallback(
    (event: React.DragEvent) => {
      if (disabled || !hasImageFile(event.dataTransfer)) return
      event.preventDefault()
      dragDepthRef.current += 1
      setIsDragOver(true)
    },
    [disabled]
  )

  const onDragOver = useCallback(
    (event: React.DragEvent) => {
      if (disabled || !hasImageFile(event.dataTransfer)) return
      event.preventDefault()
      event.dataTransfer.dropEffect = 'copy'
    },
    [disabled]
  )

  const onDragLeave = useCallback(() => {
    if (dragDepthRef.current <= 0) return
    dragDepthRef.current -= 1
    if (dragDepthRef.current === 0) {
      setIsDragOver(false)
    }
  }, [])

  const onDrop = useCallback(
    (event: React.DragEvent) => {
      dragDepthRef.current = 0
      setIsDragOver(false)
      if (disabled) return
      const files = Array.from(event.dataTransfer.files ?? [])
      const imageFile = files.find((f) => f.type.startsWith('image/'))
      if (!imageFile) return
      event.preventDefault()
      void onImageBlob(imageFile)
    },
    [disabled, onImageBlob]
  )

  return {
    isDragOver,
    dropZoneProps: { onDragEnter, onDragOver, onDragLeave, onDrop }
  }
}
