/** Der Timer speichert nur Zeitstempel. So stimmt er auch, wenn der Browser pausiert oder neu startet. */
export interface TimerState {
  endsAt: number
  durationSec: number
  label: string
  /** Signal wurde schon abgespielt */
  signaled: boolean
}

export const startTimer = (durationSec: number, label: string, nowMs: number): TimerState => ({
  endsAt: nowMs + durationSec * 1000,
  durationSec,
  label,
  signaled: false,
})

/** Verbleibende Sekunden; negativ, wenn die Pause schon vorbei ist. */
export const remainingSec = (t: TimerState, nowMs: number) => Math.ceil((t.endsAt - nowMs) / 1000)

/** +15/−15 s. Nach Ablauf zählt +15 s ab jetzt. */
export function adjustTimer(t: TimerState, deltaSec: number, nowMs: number): TimerState {
  const endsAt = Math.max(nowMs, Math.max(t.endsAt, nowMs) + deltaSec * 1000)
  return {
    ...t,
    endsAt,
    durationSec: Math.max(1, t.durationSec + deltaSec),
    signaled: endsAt > nowMs ? false : t.signaled,
  }
}

export const isDue = (t: TimerState, nowMs: number) => !t.signaled && nowMs >= t.endsAt

/** Nach langer Unterbrechung kein verspätetes Signal mehr. */
export const isTooLate = (t: TimerState, nowMs: number) => nowMs - t.endsAt > 60_000
