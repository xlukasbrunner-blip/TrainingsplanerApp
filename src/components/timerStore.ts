import { useEffect, useState, useSyncExternalStore } from 'react'
import { getSettings } from '../db/db'
import { adjustTimer, isDue, isTooLate, remainingSec, startTimer, type TimerState } from '../logic/timer'

const KEY = 'pausentimer'
const listeners = new Set<() => void>()
let state: TimerState | null = load()
let audio: AudioContext | null = null

function load(): TimerState | null {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? 'null') as TimerState | null
    return saved && !isTooLate(saved, Date.now()) ? saved : null
  } catch {
    return null
  }
}

function set(next: TimerState | null) {
  state = next
  if (next) localStorage.setItem(KEY, JSON.stringify(next))
  else localStorage.removeItem(KEY)
  listeners.forEach((l) => l())
}

export const timer = {
  start: (sec: number, label: string) => set(startTimer(sec, label, Date.now())),
  adjust: (deltaSec: number) => state && set(adjustTimer(state, deltaSec, Date.now())),
  stop: () => set(null),
}

/** Browser erlauben Ton erst nach einem Tippen; deshalb bei jeder Berührung freischalten. */
function unlockAudio() {
  audio ??= new AudioContext()
  if (audio.state !== 'running') void audio.resume()
}
document.addEventListener('pointerdown', unlockAudio)
document.addEventListener('keydown', unlockAudio)

export async function signal() {
  navigator.vibrate?.([250, 120, 250])
  if ((await getSettings()).vibrateOnly || !audio) return
  if (audio.state !== 'running') await audio.resume()
  for (const [delay, frequency] of [[0, 880], [0.22, 1175]]) {
    const at = audio.currentTime + delay
    const tone = audio.createOscillator()
    const volume = audio.createGain()
    tone.frequency.value = frequency
    volume.gain.setValueAtTime(0.0001, at)
    volume.gain.exponentialRampToValueAtTime(0.5, at + 0.02)
    volume.gain.exponentialRampToValueAtTime(0.0001, at + 0.2)
    tone.connect(volume).connect(audio.destination)
    tone.start(at)
    tone.stop(at + 0.21)
  }
}

setInterval(() => {
  const nowMs = Date.now()
  if (!state || !isDue(state, nowMs)) return
  const late = isTooLate(state, nowMs)
  set(late ? null : { ...state, signaled: true })
  if (!late) void signal()
}, 200)

const subscribe = (l: () => void) => {
  listeners.add(l)
  return () => { listeners.delete(l) }
}

export function useTimer() {
  const current = useSyncExternalStore(subscribe, () => state)
  const [, tick] = useState(0)
  useEffect(() => {
    if (!current) return
    const t = setInterval(() => tick((n) => n + 1), 200)
    return () => clearInterval(t)
  }, [current])
  return current && { ...current, remaining: remainingSec(current, Date.now()) }
}

/** Hält den Bildschirm an, solange ein Training läuft und die App sichtbar ist. */
export function useWakeLock(active: boolean) {
  useEffect(() => {
    if (!active || !('wakeLock' in navigator)) return
    let lock: WakeLockSentinel | null = null
    let ended = false
    const request = async () => {
      if (document.visibilityState !== 'visible') return
      try {
        const fresh = await navigator.wakeLock.request('screen')
        if (ended) void fresh.release()
        else lock = fresh
      } catch {
        // z. B. Energiesparmodus: dann geht der Bildschirm normal aus
      }
    }
    void request()
    document.addEventListener('visibilitychange', request)
    return () => {
      ended = true
      document.removeEventListener('visibilitychange', request)
      void lock?.release()
    }
  }, [active])
}
