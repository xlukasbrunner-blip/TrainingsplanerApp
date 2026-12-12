import { PROGRESSIONS, type Exercise, type MeasureType, type MicroKind, type Progression, type Session, type SetEntry, type SetValues, type Side, type Slot } from '../db/types'
import { currentE1rm, roundTo } from './e1rm'
import { percentOf1rm } from './rirTable'
import { bySetOrder, formatNumber, formatSet, pickValues, targetValues, usesSeconds } from './sets'

/** Eine frühere Einheit dieser Übung in dieser Rolle, mit dem Soll von damals. */
export interface PastUnit {
  entries: SetEntry[]
  slot: Slot
  mesoId?: string
  microIndex?: number
}

export interface Suggestion {
  /** Werte zum Vorausfüllen je Satz */
  valuesFor: (setIndex: number, side?: Side) => SetValues
  /** Gewichtsspanne in kg, bei Körpergewicht als Zusatzgewicht */
  loadRange?: [number, number]
  reason: string
}

export interface SuggestInput {
  slot: Slot
  exercise: Exercise
  past: PastUnit[]
  bodyweightKg?: number
  maxE1rmChange?: number
  microKind?: MicroKind
  mesoId?: string
  microIndex?: number
}

const SCHEMES: Record<MeasureType, Progression[]> = {
  weight: ['rir', 'load', 'double', 'volume', 'none'],
  bodyweight: ['rir', 'load', 'double', 'volume', 'none'],
  isometric: ['time', 'volume', 'none'],
  skill: ['level', 'time', 'volume', 'none'],
  plyo: ['plyo', 'none'],
  distance: ['none'],
  time: ['time', 'none'],
}
/** Nur Schemata, die zur Messart passen. */
export const schemesFor = (type: MeasureType) => SCHEMES[type]
export const schemeOptions = (type: MeasureType) =>
  Object.fromEntries(SCHEMES[type].map((p) => [p, PROGRESSIONS[p]])) as Record<Progression, string>

/** Slot-Einstellung → bei Main das Schema des Blocks (Standard RIR) → Einstellung der Übung. */
export function schemeOf(slot: Slot, exercise: Exercise, mainDefault: Progression = 'rir'): Progression {
  const allowed = schemesFor(exercise.measureType)
  const wanted = [slot.progression, slot.role === 'main' ? mainDefault : undefined, exercise.defaultProgression]
  return wanted.find((p) => p && allowed.includes(p)) ?? 'none'
}

/**
 * Frühere Einheiten (älteste zuerst) mit derselben Übung und Rolle.
 * Deload-Einheiten fehlen, weil sie absichtlich leicht sind.
 */
export function pastUnits(entries: SetEntry[], sessions: Map<string, Session>, slot: Slot, sessionId: string, before: string): PastUnit[] {
  const units = new Map<string, PastUnit & { startedAt: string }>()
  for (const e of entries) {
    const session = sessions.get(e.sessionId)
    if (e.deleted || e.isWarmup || e.exerciseId !== slot.exerciseId || e.role !== slot.role) continue
    if (!session || session.deleted || session.id === sessionId || session.startedAt >= before || session.microKind === 'deload') continue
    const target = session.slots.find((s) => s.id === e.slotId)
    if (!target) continue
    const key = `${e.sessionId}|${e.slotId}`
    const unit = units.get(key)
      ?? { entries: [], slot: target, mesoId: session.mesoId, microIndex: session.microIndex, startedAt: session.startedAt }
    unit.entries.push(e)
    units.set(key, unit)
  }
  for (const unit of units.values()) unit.entries.sort(bySetOrder)
  return [...units.values()].sort((a, b) => a.startedAt.localeCompare(b.startedAt) || a.slot.group.localeCompare(b.slot.group))
}

const kgOf = (v: SetValues, type: MeasureType) => (type === 'weight' ? v.weightKg : v.addedWeightKg) ?? 0
const topKg = (unit: PastUnit, type: MeasureType) => Math.max(...unit.entries.map((e) => kgOf(e, type)))
const setCount = (entries: SetEntry[]) => new Set(entries.map((e) => e.setIndex)).size

type Outcome = 'done' | 'hard' | 'missed'
/**
 * geschafft: alle geplanten Sätze mit vollem Gewicht, Mindestmenge und Ziel-RIR
 * zu schwer: Menge geschafft, aber weniger RIR als geplant oder Sätze ausgelassen → wiederholen
 * verfehlt: in mindestens einem Satz unter der Mindestmenge
 */
export function outcomeOf(unit: PastUnit, type: MeasureType): Outcome {
  const { entries, slot } = unit
  const seconds = usesSeconds(type, slot.unit)
  const minimum = (seconds ? slot.seconds : slot.repsMin) ?? 0
  if (entries.some((e) => ((seconds ? e.seconds : e.reps) ?? 0) < minimum)) return 'missed'
  const top = topKg(unit, type)
  const full = entries.filter((e) => kgOf(e, type) === top)
  const tooHard = entries.some((e) => e.rir !== undefined && slot.targetRir !== undefined && e.rir < slot.targetRir)
  return tooHard || setCount(full) < slot.sets ? 'hard' : 'done'
}

const withRir = (v: SetValues, slot: Slot): SetValues => ({ ...v, rir: slot.targetRir ?? v.rir })
const rirText = (slot: Slot) =>
  slot.targetRir === undefined ? '' : ` für RIR ${formatNumber(slot.targetRir)}${slot.targetRirMax ? `–${formatNumber(slot.targetRirMax)}` : ''}`

/** Fehlt ein früherer Wert, wird kein Gewicht erfunden. */
function firstTime({ slot, exercise }: SuggestInput): Suggestion {
  const loaded = exercise.measureType === 'weight'
  return {
    valuesFor: () => withRir(targetValues(slot, exercise), slot),
    reason: loaded ? `Noch kein früherer Wert: Such ein Gewicht${rirText(slot)}.` : 'Erstes Mal: Starte mit dem Plan.',
  }
}

/** Werte vom letzten Mal, Satz für Satz. */
function lastValues(unit: PastUnit, setIndex: number, side?: Side): SetValues {
  const own = unit.entries.filter((e) => e.side === side)
  const pool = own.length ? own : unit.entries
  return pickValues(pool.find((x) => x.setIndex === setIndex) ?? pool[pool.length - 1])
}

const setKg = (type: MeasureType, kg: number): SetValues =>
  type === 'weight' ? { weightKg: kg } : { addedWeightKg: kg > 0 ? kg : undefined }

export function suggest(input: SuggestInput): Suggestion {
  const { slot, exercise, past, microKind } = input
  const scheme = schemeOf(slot, exercise)
  const last = past[past.length - 1]
  const repeatLast = (reason: string): Suggestion => ({ valuesFor: (i, side) => withRir(lastValues(last, i, side), slot), reason })

  if (!last) return firstTime(input)
  if (scheme === 'none') return repeatLast('')
  if (scheme === 'rir') return rirScheme(input) ?? doubleScheme(input, 'Kein e1RM möglich (1–12 Wdh mit RIR nötig). ')
  if (scheme === 'plyo') return plyoScheme(input)
  if (microKind === 'deload' || microKind === 'intro') return easyWeek(input)
  if (scheme === 'load') return loadScheme(input)
  if (scheme === 'double') return doubleScheme(input)
  if (scheme === 'level') return levelScheme(input)
  if (scheme === 'time') return timeScheme(input)
  // Volumen: Die Satzzahl steigt über den Plan, das Gewicht folgt der Double Progression.
  const type = exercise.measureType
  if (type === 'weight' || type === 'bodyweight') return doubleScheme(input, 'Mehr Sätze über den Block. ')
  return repeatLast('Mehr Sätze über den Block, Dauer bleibt.')
}

/** Intro und Deload ohne e1RM: Gewicht halten bzw. 10 % runter, Menge an der Untergrenze. */
function easyWeek({ slot, exercise, past, microKind }: SuggestInput): Suggestion {
  const last = past[past.length - 1]
  const type = exercise.measureType
  const deload = microKind === 'deload'
  const kg = roundTo(topKg(last, type) * (deload ? 0.9 : 1), exercise.roundingStepKg)
  const loaded = type === 'weight' || type === 'bodyweight' || type === 'isometric'
  return {
    valuesFor: (i, side) => withRir({
      ...lastValues(last, i, side),
      ...(loaded && setKg(type, kg)),
      ...(usesSeconds(type, slot.unit) ? { seconds: slot.seconds ?? last.entries[0].seconds } : { reps: slot.repsMin ?? last.entries[0].reps }),
    }, slot),
    reason: deload ? 'Deload: bewusst leicht, saubere Technik.' : 'Intro: bewusst vorsichtig starten.',
  }
}

function rirScheme({ slot, exercise, past, bodyweightKg, maxE1rmChange }: SuggestInput): Suggestion | undefined {
  const type = exercise.measureType
  const isBodyweight = type === 'bodyweight'
  if (isBodyweight && !bodyweightKg) {
    const fallback = doubleScheme({ slot, exercise, past })
    return { ...fallback, reason: `Trag für die Berechnung dein Körpergewicht in den Einstellungen ein. ${fallback.reason}` }
  }
  const e1rm = currentE1rm(past.map((u) => u.entries), exercise, bodyweightKg, maxE1rmChange)
  const reps = slot.repsMin
  const low = slot.targetRir ?? 2
  const high = slot.targetRirMax
  const ranged = high !== undefined && high > low
  const middle = ranged ? Math.round(low + high) / 2 : low
  const kgFor = (rir: number) => {
    const percent = percentOf1rm(reps, Math.min(6, Math.max(0, rir)))
    if (!e1rm || !percent) return undefined
    return Math.max(0, roundTo(e1rm * percent - (isBodyweight ? bodyweightKg! : 0), exercise.roundingStepKg))
  }
  const kg = kgFor(middle)
  // Mehr RIR = leichter. Ohne eigenen RIR-Bereich gilt eine halbe Stufe nach oben und unten.
  const light = kgFor(ranged ? high : middle + 0.5)
  const heavy = kgFor(ranged ? low : middle - 0.5)
  if (kg === undefined || light === undefined || heavy === undefined) return undefined
  const base = isBodyweight ? ` inkl. ${formatNumber(bodyweightKg!)} kg Körpergewicht` : ''
  return {
    // RIR passend zum Gewicht in der Mitte der Spanne, sonst würde das e1RM mit jedem Training etwas abdriften.
    valuesFor: () => ({ ...setKg(type, kg), reps, rir: middle }),
    loadRange: [light, heavy],
    reason: isBodyweight && heavy === 0
      ? 'Ohne Zusatzgewicht. Steuere über die Wiederholungen.'
      : `Aus deinem e1RM von ${formatNumber(Math.round(e1rm! * 10) / 10)} kg${base}.`,
  }
}

function loadScheme({ slot, exercise, past, mesoId, microIndex }: SuggestInput): Suggestion {
  const type = exercise.measureType
  const step = exercise.roundingStepKg
  const last = past[past.length - 1]
  const kg = topKg(last, type)
  const at = (value: number, reason: string): Suggestion => ({
    valuesFor: () => withRir({ ...setKg(type, value), reps: slot.repsMin }, slot),
    reason,
  })
  const outcome = outcomeOf(last, type)
  if (outcome === 'missed') {
    const before = past[past.length - 2]
    if (before && outcomeOf(before, type) === 'missed' && topKg(before, type) === kg) {
      const lower = Math.min(roundTo(kg * 0.925, step), Math.max(0, kg - step))
      return at(lower, 'Zweimal verfehlt: etwas leichter neu aufbauen.')
    }
    return at(kg, 'Letztes Mal verfehlt: Gewicht wiederholen.')
  }
  if (outcome === 'hard') return at(kg, 'War schwerer als geplant: Gewicht wiederholen.')
  if (mesoId && last.mesoId === mesoId && last.microIndex === microIndex) {
    return at(kg, 'Gesteigert wird erst im nächsten Mikrozyklus.')
  }
  return at(kg + step, `Alles geschafft: +${formatNumber(step)} kg.`)
}

function doubleScheme({ slot, exercise, past }: SuggestInput, prefix = ''): Suggestion {
  const type = exercise.measureType
  const last = past[past.length - 1]
  const kg = topKg(last, type)
  const from = slot.repsMin ?? 1
  const to = slot.repsMax ?? from
  const outcome = outcomeOf(last, type)
  if (outcome === 'done' && last.entries.every((e) => (e.reps ?? 0) >= to)) {
    return {
      valuesFor: () => withRir({ ...setKg(type, kg + exercise.roundingStepKg), reps: from }, slot),
      reason: `${prefix}Obergrenze geschafft: +${formatNumber(exercise.roundingStepKg)} kg, zurück auf ${from} Wdh.`,
    }
  }
  const more = outcome === 'done' ? 1 : 0
  return {
    valuesFor: (i, side) => {
      const before = lastValues(last, i, side)
      const reps = Math.min(to, Math.max(from, (before.reps ?? from) + more))
      return withRir({ ...setKg(type, kg), reps }, slot)
    },
    reason: prefix + (more ? 'Gleiches Gewicht, eine Wdh mehr.' : outcome === 'hard' ? 'War schwerer als geplant: wiederholen.' : 'Untergrenze verfehlt: wiederholen.'),
  }
}

const timeStep = (seconds: number) => (seconds < 15 ? 2 : seconds < 30 ? 3 : 5)

function timeScheme({ slot, exercise, past, mesoId, microIndex }: SuggestInput): Suggestion {
  const type = exercise.measureType
  if (!usesSeconds(type, slot.unit)) return levelScheme({ slot, exercise, past })
  const last = past[past.length - 1]
  const weakest = Math.min(...last.entries.map((e) => e.seconds ?? 0))
  const kg = topKg(last, type)
  const at = (seconds: number, reason: string, added = kg): Suggestion => ({
    valuesFor: (i, side) => withRir({ ...lastValues(last, i, side), ...(type === 'isometric' && setKg(type, added)), seconds }, slot),
    reason,
  })
  const outcome = outcomeOf(last, type)
  if (outcome !== 'done') return at(Math.max(weakest, slot.seconds ?? 0), outcome === 'hard' ? 'War schwerer als geplant: wiederholen.' : 'Letztes Mal verfehlt: wiederholen.')
  if (slot.secondsMax !== undefined && weakest >= slot.secondsMax) {
    return type === 'isometric'
      ? at(slot.seconds ?? weakest, `Zielzeit erreicht: +${formatNumber(exercise.roundingStepKg)} kg oder eine schwerere Variante.`, kg + exercise.roundingStepKg)
      : at(weakest, 'Zielzeit erreicht: Nimm eine schwerere Variante.')
  }
  if (mesoId && last.mesoId === mesoId && last.microIndex === microIndex) return at(weakest, 'Gesteigert wird erst im nächsten Mikrozyklus.')
  const next = Math.min(slot.secondsMax ?? Infinity, weakest + timeStep(weakest))
  return at(next, `Alles gehalten: +${formatNumber(next - weakest)} s.`)
}

function levelScheme({ slot, exercise, past }: SuggestInput): Suggestion {
  const last = past[past.length - 1]
  const key = usesSeconds(exercise.measureType, slot.unit) ? 'seconds' : 'reps'
  const start = (key === 'seconds' ? slot.seconds : slot.repsMin) ?? 1
  const goal = (key === 'seconds' ? slot.secondsMax : slot.repsMax) ?? start
  const level = last.entries[0].skillLevel
  const reached = (u?: PastUnit) =>
    !!u && u.entries.every((e) => e.skillLevel === level && (e[key] ?? 0) >= goal) && setCount(u.entries) >= u.slot.sets
  const at = (amount: number, skillLevel: string | undefined, reason: string): Suggestion => ({
    valuesFor: () => withRir({ skillLevel, [key]: amount }, slot),
    reason,
  })
  if (reached(last) && reached(past[past.length - 2])) {
    const next = level ? exercise.skillLevels[exercise.skillLevels.indexOf(level) + 1] : undefined
    return next ? at(start, next, `Ziel zweimal erreicht: nächste Stufe „${next}“.`) : at(goal, level, 'Ziel zweimal erreicht: Nimm eine schwerere Variante.')
  }
  if (reached(last)) return at(goal, level, 'Ziel erreicht: Noch einmal bestätigen, dann kommt die nächste Stufe.')
  const weakest = Math.min(...last.entries.map((e) => e[key] ?? 0))
  if (outcomeOf(last, exercise.measureType) !== 'done') return at(Math.max(start, weakest), level, 'Auf dieser Stufe festigen.')
  return at(Math.min(goal, weakest + (key === 'seconds' ? timeStep(weakest) : 1)), level, 'Auf dieser Stufe etwas mehr.')
}

function plyoScheme({ slot, past }: SuggestInput): Suggestion {
  const last = past[past.length - 1]
  const best = Math.max(0, ...last.entries.map((e) => e.heightCm ?? 0))
  return {
    valuesFor: (i, side) => ({ ...lastValues(last, i, side), contacts: slot.repsMin ?? last.entries[0].contacts, heightCm: best || undefined }),
    reason: best
      ? `Letzte Bestmarke ${formatNumber(best)} cm. Qualität vor Menge: Werden die Sprünge deutlich schwächer, hör auf.`
      : 'Wenige, saubere Kontakte. Trag Höhe oder Weite ein, damit du Fortschritt siehst.',
  }
}

/** Vorausfüllung im Training: Was du heute schon gemacht hast, geht vor. */
export function valuesForSet(s: Suggestion, today: SetEntry[], setIndex: number, side?: Side): SetValues {
  const planned = s.valuesFor(setIndex, side)
  const earlier = today.filter((e) => !e.isWarmup && e.setIndex <= setIndex).sort(bySetOrder)
  const own = earlier.filter((e) => e.side === side)
  const before = (own.length ? own : earlier).at(-1)
  if (!before) return planned
  const { weightKg, addedWeightKg, skillLevel } = before
  return { ...planned, weightKg, addedWeightKg, skillLevel }
}

/** Vorschlag als Text, z. B. "3 × 8 · RIR 2 · 177,5–182,5 kg"; leer, wenn es nichts zu sagen gibt. */
export function formatSuggestion(s: Suggestion, slot: Slot, exercise: Exercise, atMeans: 'RIR' | 'RPE', unilateral = exercise.unilateral): string {
  const type = exercise.measureType
  const first = s.valuesFor(0, unilateral ? 'L' : undefined)
  if (s.loadRange) {
    const [low, high] = s.loadRange
    const rir = slot.targetRir ?? first.rir
    const rirPart = `RIR ${formatNumber(rir!)}${slot.targetRirMax !== undefined && slot.targetRirMax !== rir ? `–${formatNumber(slot.targetRirMax)}` : ''}`
    const kg = low === high ? formatNumber(low) : `${formatNumber(low)}–${formatNumber(high)}`
    return [`${slot.sets} × ${first.reps}`, rirPart, high === 0 ? 'ohne Zusatzgewicht' : `${type === 'bodyweight' ? '+' : ''}${kg} kg`].join(' · ')
  }
  if (type === 'weight' && first.weightKg === undefined) return ''
  const sides: (Side | undefined)[] = unilateral ? ['L', 'R'] : [undefined]
  const texts = Array.from({ length: slot.sets }, (_, i) =>
    sides.map((side) => `${side ? `${side} ` : ''}${formatSet(s.valuesFor(i, side), type, atMeans)}`).join('; '))
  return new Set(texts).size === 1 && !unilateral ? `${slot.sets} × ${texts[0]}` : texts.join('; ')
}

/** Sinkt die RIR bei gleichem Gewicht zweimal in Folge deutlich, fühlt es sich schwerer an. */
export function looksFatigued(past: PastUnit[], type: MeasureType): boolean {
  if (type !== 'weight' && type !== 'bodyweight') return false
  const units = past.slice(-3)
  if (units.length < 3 || units.some((u) => u.entries.some((e) => e.rir === undefined))) return false
  const average = (u: PastUnit, key: 'rir' | 'reps') => u.entries.reduce((sum, e) => sum + (e[key] ?? 0), 0) / u.entries.length
  const [a, b, c] = units
  const sameLoad = topKg(a, type) === topKg(b, type) && topKg(b, type) === topKg(c, type)
  const notMoreReps = average(c, 'reps') <= average(a, 'reps') + 0.01
  return sameLoad && notMoreReps && average(b, 'rir') < average(a, 'rir') && average(c, 'rir') < average(b, 'rir')
    && average(a, 'rir') - average(c, 'rir') >= 1
    // Sinkt die RIR nur wie geplant, ist das keine Ermüdung
    && average(c, 'rir') < (c.slot.targetRir ?? Infinity)
}
