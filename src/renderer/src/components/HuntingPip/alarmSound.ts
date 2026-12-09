import type { AlarmId } from './alarmSchedule'

/** 알람 소리 (소리 파일 없이 Web Audio로 짧은 음을 낸다) */

/** [주파수 Hz, 시작 시각 s] — 버프는 두 음을 두 번, 원하는 간격은 짧게 두 번 */
const TONES: Record<AlarmId, ReadonlyArray<readonly [number, number]>> = {
  buff: [
    [880, 0],
    [1175, 0.18],
    [880, 0.6],
    [1175, 0.78]
  ],
  custom: [
    [988, 0],
    [988, 0.2]
  ]
}
const TONE_SECONDS = 0.16
/** 소리 크기 100%일 때의 최대 음량 */
const MAX_GAIN = 0.6

/**
 * 소리 크기(0~100%) → 음량. 귀에 들리는 차이가 고르게 느껴지도록 제곱으로 줄인다
 * (기본 70%는 예전 고정 음량 0.3과 거의 같다)
 */
export function volumeToGain(volume: number): number {
  const ratio = Math.min(100, Math.max(0, volume)) / 100
  return MAX_GAIN * ratio * ratio
}

let audioContext: AudioContext | null = null

function getAudioContext(): AudioContext | null {
  try {
    audioContext ??= new AudioContext()
    if (audioContext.state === 'suspended') {
      void audioContext.resume().catch(() => {
        // 재생을 못 해도 화면 알림은 보인다
      })
    }
    return audioContext
  } catch {
    return null
  }
}

/** 알람을 켤 때(사용자 조작 중) 미리 불러 두면 첫 알람부터 바로 소리가 난다 */
export function primeAlarmSound(): void {
  getAudioContext()
}

/** 알람 소리를 낸다. volume은 0~100% (0이면 내지 않는다) */
export function playAlarmSound(id: AlarmId, volume: number): void {
  const peak = volumeToGain(volume)
  if (peak <= 0) return
  const context = getAudioContext()
  if (!context) return
  try {
    const base = context.currentTime
    for (const [frequency, offset] of TONES[id]) {
      const oscillator = context.createOscillator()
      const gain = context.createGain()
      const start = base + offset
      oscillator.type = 'sine'
      oscillator.frequency.value = frequency
      gain.gain.setValueAtTime(0, start)
      gain.gain.linearRampToValueAtTime(peak, start + 0.02)
      // 지수 감소는 0으로 갈 수 없어 아주 작은 값까지 줄인다 (작은 소리 크기에서도 올라가지 않게 peak보다 작게)
      gain.gain.exponentialRampToValueAtTime(Math.min(0.001, peak / 100), start + TONE_SECONDS)
      oscillator.connect(gain).connect(context.destination)
      oscillator.start(start)
      oscillator.stop(start + TONE_SECONDS + 0.02)
    }
  } catch {
    // 재생을 못 해도 화면 알림은 보인다
  }
}
