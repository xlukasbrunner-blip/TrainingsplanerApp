import type { Exercise, MeasureType, Muscle, MuscleFactors, SetEntry, SetValues, Slot } from '../db/types'

export type NumberKey = Exclude<keyof SetValues, 'skillLevel'>
export interface Field {
  key: NumberKey
  label: string
  required?: boolean
}

/** Welche Felder ein Satz hat, hängt von der Messart ab (Abschnitt 4). */
export function fieldsFor(type: MeasureType, unit: Slot['unit'] = 'seconds'): Field[] {
  const rir: Field = { key: 'rir', label: 'RIR' }
  const added: Field = { key: 'addedWeightKg', label: '+ kg' }
  const seconds: Field = { key: 'seconds', label: 'Sek.', required: true }
  const reps: Field = { key: 'reps', label: 'Wdh', required: true }
  switch (type) {
    case 'weight': return [{ key: 'weightKg', label: 'kg', required: true }, reps, rir]
    case 'bodyweight': return [added, reps, rir]
    case 'isometric': return [added, seconds, rir]
    case 'skill': return [unit === 'reps' ? reps : seconds, rir]
    case 'plyo': return [{ key: 'contacts', label: 'Kontakte', required: true }, { key: 'heightCm', label: 'cm' }, added]
    case 'distance': return [{ key: 'distanceM', label: 'Meter', required: true }, { key: 'weightKg', label: 'kg' }, { key: 'seconds', label: 'Sek.' }]
    case 'time': return [seconds]
  }
}

export const formatNumber = (n: number) => String(Math.round(n * 100) / 100).replace('.', ',')

/** Kompakte Schreibweise wie in der Schnelleingabe, z. B. "180x8@2". */
export function formatSet(v: SetValues, type: MeasureType, atMeans: 'RIR' | 'RPE' = 'RIR'): string {
  const at = v.rir === undefined ? '' : `@${formatNumber(atMeans === 'RPE' ? 10 - v.rir : v.rir)}`
  const added = v.addedWeightKg ? `+${formatNumber(v.addedWeightKg)}x` : ''
  const amount = v.seconds !== undefined ? `${formatNumber(v.seconds)}s` : `${v.reps ?? '?'}`
  switch (type) {
    case 'weight': return `${formatNumber(v.weightKg ?? 0)}x${v.reps ?? '?'}${at}`
    case 'bodyweight': return `${added}${v.reps ?? '?'}${at}`
    case 'isometric':
    case 'time': return `${added}${amount}${at}`
    case 'skill': return `${v.skillLevel ? `${v.skillLevel} ` : ''}${amount}${at}`
    case 'plyo': return `${added}${v.contacts ?? '?'}${v.heightCm ? ` (${formatNumber(v.heightCm)} cm)` : ''}`
    case 'distance':
      return [
        `${formatNumber(v.distanceM ?? 0)}m`,
        v.weightKg !== undefined && `${formatNumber(v.weightKg)}kg`,
        v.seconds !== undefined && formatClock(v.seconds),
      ].filter(Boolean).join(' ')
  }
}

/** Mehrere Sätze hintereinander, z. B. "180x8@2; 180x7@1". */
export const formatSets = (entries: SetEntry[], type: MeasureType, atMeans: 'RIR' | 'RPE') =>
  [...entries].sort(bySetOrder).map((e) => `${e.side ? `${e.side} ` : ''}${formatSet(e, type, atMeans)}`).join('; ')

export const formatDate = (iso: string) =>
  new Date(iso).toLocaleDateString('de-DE', { weekday: 'short', day: '2-digit', month: '2-digit', year: 'numeric' })

export const formatClock = (totalSec: number) => {
  const s = Math.max(0, Math.round(totalSec))
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}

const range = (min?: number, max?: number, suffix = '') => {
  if (min === undefined && max === undefined) return ''
  if (min === undefined || max === undefined || min === max) return `${formatNumber((min ?? max)!)}${suffix}`
  return `${formatNumber(min)}–${formatNumber(max)}${suffix}`
}

export const usesSeconds = (type: MeasureType, unit: Slot['unit']) =>
  type === 'isometric' || type === 'time' || (type === 'skill' && unit !== 'reps')

/** Soll als Text, z. B. "3 × 8–10 · RIR 2". */
export function formatTarget(slot: Slot, type: MeasureType): string {
  const amount =
    type === 'distance' ? range(slot.distanceM, undefined, ' m')
    : usesSeconds(type, slot.unit) ? range(slot.seconds, slot.secondsMax, ' s')
    : range(slot.repsMin, slot.repsMax)
  const rir = range(slot.targetRir, slot.targetRirMax)
  return `${slot.sets}${amount ? ` × ${amount}` : ' Sätze'}${rir ? ` · RIR ${rir}` : ''}`
}

/** Startwerte aus dem Plan, wenn es noch kein letztes Mal gibt. */
export function targetValues(slot: Slot, exercise: Exercise): SetValues {
  const type = exercise.measureType
  const v: SetValues = {}
  if (type === 'distance') v.distanceM = slot.distanceM
  else if (usesSeconds(type, slot.unit)) v.seconds = slot.seconds
  else if (type === 'plyo') v.contacts = slot.repsMin
  else v.reps = slot.repsMin
  if (type === 'skill') v.skillLevel = exercise.skillLevels[0]
  return v
}

export function pickValues(v: SetValues): SetValues {
  const { weightKg, addedWeightKg, reps, seconds, distanceM, contacts, heightCm, skillLevel, rir } = v
  return { weightKg, addedWeightKg, reps, seconds, distanceM, contacts, heightCm, skillLevel, rir }
}

/**
 * Arbeitssätze der letzten Einheit mit dieser Übung in dieser Rolle.
 * Kam die Übung dort mehrfach vor, zählt bevorzugt derselbe Platz im Plan.
 */
export function lastTime(entries: SetEntry[], slot: Slot, sessionId: string, before: string): SetEntry[] {
  const candidates = entries.filter(
    (e) =>
      !e.deleted && !e.isWarmup && e.exerciseId === slot.exerciseId && e.role === slot.role &&
      e.sessionId !== sessionId && e.completedAt < before,
  )
  if (candidates.length === 0) return []
  const latest = candidates.reduce((a, b) => (b.completedAt > a.completedAt ? b : a))
  const ofSession = candidates.filter((e) => e.sessionId === latest.sessionId)
  const slotId = ofSession.some((e) => e.slotId === slot.id) ? slot.id : latest.slotId
  return ofSession.filter((e) => e.slotId === slotId).sort(bySetOrder)
}

export const bySetOrder = (a: SetEntry, b: SetEntry) =>
  a.setIndex - b.setIndex || (a.side ?? '').localeCompare(b.side ?? '')

/** Vorausfüllung: gleicher Satz vom letzten Mal → letzter Satz vom letzten Mal → voriger Satz heute → Plan. */
export function prefill(
  slot: Slot, exercise: Exercise, last: SetEntry[], today: SetEntry[], setIndex: number, side?: SetEntry['side'],
): SetValues {
  const sameSide = (e: SetEntry) => e.side === side
  const fromLast = last.find((e) => e.setIndex === setIndex && sameSide(e)) ?? last.filter(sameSide).at(-1) ?? last.at(-1)
  const earlier = today.filter((e) => !e.isWarmup && e.setIndex <= setIndex).sort(bySetOrder)
  const fromToday = earlier.filter(sameSide).at(-1) ?? earlier.at(-1)
  const source = fromLast ?? fromToday
  return { ...(source ? pickValues(source) : targetValues(slot, exercise)), rir: slot.targetRir ?? source?.rir }
}

/** Arbeitssätze zählen: Aufwärmen zählt nicht, links + rechts zählen zusammen als ein Satz. */
export function countWorkSets(entries: SetEntry[]): number {
  return new Set(entries.filter((e) => !e.deleted && !e.isWarmup).map((e) => `${e.sessionId}|${e.slotId}|${e.setIndex}`)).size
}

/** Volumen je Muskel = Summe aus Arbeitssätzen × Faktor (Abschnitt 5), größtes zuerst. */
export function volumePerMuscle(entries: SetEntry[], factorsOf: (exerciseId: string) => MuscleFactors | undefined): [Muscle, number][] {
  const total = new Map<Muscle, number>()
  for (const id of new Set(entries.map((e) => e.exerciseId))) {
    const sets = countWorkSets(entries.filter((e) => e.exerciseId === id))
    for (const [muscle, factor] of Object.entries(factorsOf(id) ?? {}) as [Muscle, number][]) {
      if (factor > 0 && sets > 0) total.set(muscle, (total.get(muscle) ?? 0) + sets * factor)
    }
  }
  return [...total].sort((a, b) => b[1] - a[1])
}
