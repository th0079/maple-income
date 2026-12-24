import { useEffect, useRef } from 'react'
import { nexonApi } from '../../services/bridge'
import { useCharacterStore } from '../../stores/characterStore'
import { useZeroPair } from '../../hooks/useZeroPair'
import { ZERO_LAYOUT } from '../../utils/characterFace'
import {
  createEmitterState,
  evalValue,
  getParticleSprite,
  prewarmEmitter,
  stepEmitter,
  type FxEmitter,
  type FxEmitterState
} from './championStatueFx'
import {
  getChampionFxEffects,
  getChampionSlotImage,
  getChampionStatueImage,
  getChampionStatueOffset,
  getFxTextureImage
} from './unionArtAssets'

/** 게임 슬롯(182×338)에서 보여 줄 영역 — 석상이 다 들어오는 위쪽 */
const VIEW = { x: 4, y: 6, width: 174, height: 250 }
/** 슬롯 배경에서 테두리를 뺀 안쪽 — 이 부분만 넓혀 깔아 양옆 세로선이 보이지 않게 한다 */
const SLOT_INNER = { x: 14, y: 14, width: 154, height: 222 }
/**
 * 챔피언 캐릭터를 놓을 슬롯 위치(발 기준)와 넥슨 캐릭터 이미지(300×300)의 발 위치.
 * 게임은 93,193에 원본 크기로 놓지만, 카드에서는 작아 보여 키우고 석상 받침 쪽으로 내린다
 */
const CHARACTER_POS = { x: 93, y: 205 }
const CHARACTER_FOOT = { x: 150, y: 200 }
const CHARACTER_SCALE = 1.3
const CSS_WIDTH = 96
const CSS_HEIGHT = Math.round((CSS_WIDTH * VIEW.height) / VIEW.width)
const FRAME_MS = 1000 / 30
/** 색 곡선을 미리 칠해 두는 시점 수 — 입자마다 색칠하지 않으려고 수명을 나눠 둔다 */
const TINT_STEPS = 8
const TINT_SIZE = 96

const imageCache = new Map<string, Promise<HTMLImageElement>>()
const lookupCache = new Map<string, Promise<string | null>>()

/** 내 캐릭터가 아닌 챔피언의 이미지를 이름으로 찾는다 (앱을 켠 동안 이름마다 한 번, 실패하면 다음에 다시) */
function lookupCharacterImage(name: string): Promise<string | null> {
  const cached = lookupCache.get(name)
  if (cached) return cached
  const pending = nexonApi
    .lookupCharacter(name)
    .then((character) => character.character_image || null)
    .catch(() => {
      lookupCache.delete(name)
      return null
    })
  lookupCache.set(name, pending)
  return pending
}

function loadImage(url: string): Promise<HTMLImageElement> {
  const cached = imageCache.get(url)
  if (cached) return cached
  const pending = new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image()
    image.onload = () => resolve(image)
    image.onerror = () => reject(new Error('champion image'))
    image.src = url
  })
  imageCache.set(url, pending)
  return pending
}

function toByte(value: number): number {
  return Math.round(Math.min(1, Math.max(0, value)) * 255)
}

/** 입자 그림에 색 곡선의 t 시점 색을 입힌다 */
function tintSprite(image: HTMLImageElement, def: FxEmitter, t: number): HTMLCanvasElement {
  const canvas = document.createElement('canvas')
  // 스프라이트 시트는 칸이 작아 원본 크기로 칠한다
  canvas.width = def.g > 1 ? image.naturalWidth : Math.min(TINT_SIZE, image.naturalWidth)
  canvas.height = def.g > 1 ? image.naturalHeight : Math.min(TINT_SIZE, image.naturalHeight)
  const ctx = canvas.getContext('2d')
  if (!ctx) return canvas
  ctx.drawImage(image, 0, 0, canvas.width, canvas.height)
  if (def.color) {
    const [r, g, b] = [0, 1, 2].map((channel) =>
      toByte(evalValue(def.color as NonNullable<FxEmitter['color']>, t, 0.5, channel))
    )
    ctx.globalCompositeOperation = 'multiply'
    ctx.fillStyle = `rgb(${r}, ${g}, ${b})`
    ctx.fillRect(0, 0, canvas.width, canvas.height)
    ctx.globalCompositeOperation = 'destination-in'
    ctx.drawImage(image, 0, 0, canvas.width, canvas.height)
  }
  return canvas
}

interface LayerEmitter {
  state: FxEmitterState
  tints: HTMLCanvasElement[]
  /** 입자 그림의 세로÷가로 (정사각형이 아닌 그림이 있다) */
  ratio: number
}

async function buildLayer(defs: FxEmitter[]): Promise<LayerEmitter[]> {
  return Promise.all(
    defs.map(async (def) => {
      const url = getFxTextureImage(def.t)
      const image = url ? await loadImage(url) : null
      const state = createEmitterState(def)
      prewarmEmitter(state, Math.random)
      const steps = def.g > 1 ? 1 : TINT_STEPS
      const tints = image
        ? Array.from({ length: steps }, (_, step) =>
            tintSprite(image, def, steps > 1 ? step / (steps - 1) : 0.5)
          )
        : []
      return { state, tints, ratio: image ? image.naturalHeight / image.naturalWidth : 1 }
    })
  )
}

function drawLayer(ctx: CanvasRenderingContext2D, layer: LayerEmitter[]): void {
  ctx.globalCompositeOperation = 'lighter'
  for (const { state, tints, ratio } of layer) {
    if (tints.length === 0) continue
    const { def } = state
    for (const particle of state.particles) {
      const sprite = getParticleSprite(def, particle)
      if (sprite.alpha <= 0 || sprite.width <= 0) continue
      const t = particle.age / particle.life
      const width = sprite.width
      const height = sprite.height * ratio
      const tint = tints[Math.min(tints.length - 1, Math.round(t * (tints.length - 1)))]
      ctx.globalAlpha = sprite.alpha
      ctx.save()
      ctx.translate(particle.x, particle.y)
      ctx.rotate(particle.rotation)
      if (def.g > 1) {
        const cell = tint.width / def.g
        const column = sprite.frame % def.g
        const row = Math.floor(sprite.frame / def.g)
        ctx.drawImage(
          tint,
          column * cell,
          row * cell,
          cell,
          cell,
          -width / 2,
          -height / 2,
          width,
          height
        )
      } else {
        ctx.drawImage(tint, -width / 2, -height / 2, width, height)
      }
      ctx.restore()
    }
  }
  ctx.globalAlpha = 1
  ctx.globalCompositeOperation = 'source-over'
}

/**
 * 챔피언 석상 — 게임처럼 슬롯 배경 위에 뒤쪽 효과(등급별 안개) · 석상 · 캐릭터 · 앞쪽 바닥 효과 순서로 그린다.
 * 효과는 가산 합성이라 어두운 슬롯 배경 위에서만 보인다. 화면에 보일 때만 돌리고, 동작 줄이기 설정이면 한 장면만 그린다
 */
export default function ChampionStatue({
  characterName,
  className,
  grade
}: {
  characterName: string
  className: string
  grade: string
}): React.JSX.Element | null {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const characterRef = useRef<HTMLImageElement[]>([])
  const redrawRef = useRef<(() => void) | null>(null)
  const ownAvatarUrl = useCharacterStore(
    (state) =>
      state.characters.find((character) => character.name === characterName)?.avatarUrl ?? null
  )
  const zeroPair = useZeroPair(ownAvatarUrl)
  const statueUrl = getChampionStatueImage(className, grade)
  const slotUrl = getChampionSlotImage()

  // 캐릭터 이미지는 석상과 따로 받아, 받는 대로 얹는다 (못 받으면 석상만 보여 준다)
  useEffect(() => {
    let cancelled = false
    characterRef.current = []
    void (async () => {
      const url = ownAvatarUrl ?? (await lookupCharacterImage(characterName))
      if (!url) return
      const pair = zeroPair
        ? await Promise.all([zeroPair.alpha, zeroPair.beta].map(loadImage)).catch(() => null)
        : null
      const images =
        pair ??
        (await loadImage(url).then(
          (image) => [image],
          () => null
        ))
      if (cancelled || !images) return
      characterRef.current = images
      redrawRef.current?.()
    })()
    return () => {
      cancelled = true
    }
  }, [characterName, ownAvatarUrl, zeroPair])

  useEffect(() => {
    const canvas = canvasRef.current
    const ctx = canvas?.getContext('2d')
    if (!canvas || !ctx || !statueUrl || !slotUrl) return
    const ratio = Math.min(2, window.devicePixelRatio || 1)
    canvas.width = CSS_WIDTH * ratio
    canvas.height = CSS_HEIGHT * ratio
    const scale = canvas.width / VIEW.width
    const effects = getChampionFxEffects(className, grade)
    const offset = getChampionStatueOffset(className, grade)
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)')

    let cancelled = false
    let frame = 0
    let last = 0
    let onScreen = true
    let draw: (() => void) | null = null

    const tick = (now: number): void => {
      frame = 0
      if (cancelled || !draw) return
      if (now - last >= FRAME_MS) {
        const dt = last === 0 ? FRAME_MS / 1000 : Math.min(0.1, (now - last) / 1000)
        last = now
        advance(dt)
        draw()
      }
      request()
    }
    let advance: (dt: number) => void = () => undefined
    const request = (): void => {
      if (frame || cancelled || !draw) return
      if (reducedMotion.matches || document.hidden || !onScreen) return
      if (!effects) return
      frame = requestAnimationFrame(tick)
    }
    const handleResume = (): void => {
      last = 0
      request()
    }
    const observer = new IntersectionObserver(([entry]) => {
      onScreen = entry.isIntersecting
      handleResume()
    })
    observer.observe(canvas)
    document.addEventListener('visibilitychange', handleResume)

    void (async () => {
      try {
        const [slot, statue, back, front] = await Promise.all([
          loadImage(slotUrl),
          loadImage(statueUrl),
          buildLayer(effects?.back ?? []),
          buildLayer(effects?.front ?? [])
        ])
        if (cancelled) return
        advance = (dt) => {
          for (const { state } of [...back, ...front]) stepEmitter(state, dt, Math.random)
        }
        draw = () => {
          ctx.setTransform(scale, 0, 0, scale, -VIEW.x * scale, -VIEW.y * scale)
          ctx.clearRect(VIEW.x, VIEW.y, VIEW.width, VIEW.height)
          ctx.drawImage(
            slot,
            SLOT_INNER.x,
            SLOT_INNER.y,
            SLOT_INNER.width,
            SLOT_INNER.height,
            VIEW.x,
            VIEW.y,
            VIEW.width,
            VIEW.height
          )
          drawLayer(ctx, back)
          ctx.drawImage(statue, offset[0], offset[1])
          // 제로는 알파·베타를 발 높이를 맞춰 나란히 세운다
          const images = characterRef.current
          const size =
            images.length > 1 ? CHARACTER_SCALE * ZERO_LAYOUT.body.scale : CHARACTER_SCALE
          images.forEach((image, index) => {
            const shift =
              images.length > 1
                ? ZERO_LAYOUT.body[index === 0 ? 'alpha' : 'beta'] *
                  image.naturalWidth *
                  CHARACTER_SCALE
                : 0
            ctx.drawImage(
              image,
              CHARACTER_POS.x + shift - CHARACTER_FOOT.x * size,
              CHARACTER_POS.y - CHARACTER_FOOT.y * size,
              image.naturalWidth * size,
              image.naturalHeight * size
            )
          })
          drawLayer(ctx, front)
        }
        redrawRef.current = draw
        draw()
        request()
      } catch {
        // 그림을 못 읽으면 칸만 비워 둔다 (카드 내용은 그대로)
      }
    })()

    return () => {
      cancelled = true
      redrawRef.current = null
      if (frame) cancelAnimationFrame(frame)
      observer.disconnect()
      document.removeEventListener('visibilitychange', handleResume)
    }
  }, [className, grade, slotUrl, statueUrl])

  if (!statueUrl) return null
  return (
    <canvas
      ref={canvasRef}
      role="img"
      aria-label={`${characterName} ${className} ${grade} 석상`}
      data-champion-statue
      className="shrink-0 rounded-lg"
      style={{ width: CSS_WIDTH, height: CSS_HEIGHT }}
    />
  )
}
