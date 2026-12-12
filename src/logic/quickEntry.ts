import type { MeasureType, SetValues } from '../db/types'

/** Rohwerte aus der Schnelleingabe, noch ohne Bezug zur Messart der Übung. */
interface Parsed {
  weightKg?: number
  addedWeightKg?: number
  count?: number
  seconds?: number
  distanceM?: number
  rir?: number
}

export type QuickResult = { ok: true; sets: SetValues[] } | { ok: false; error: string }

class QuickError extends Error {}

const NUM = '\\d+(?:\\.\\d+)?'
const LOAD_SET = new RegExp(`^(\\+)?(${NUM})(?:kg)?x(\\d+)(s)?(?:@(${NUM}))?$`)
const PLAIN_SET = new RegExp(`^(\\d+)(s)?(?:@(${NUM}))?$`)

function parseOne(raw: string, atMeans: 'RIR' | 'RPE'): Parsed {
  const text = raw
    .trim()
    .toLowerCase()
    .replace(/,/g, '.')
    .replace(/[×*]/g, 'x')
    .replace(/\s*([x@])\s*/g, '$1')
    .replace(/^\+\s+/, '+')
    .replace(/(\d)\s+(kg|m|s)(?=\s|x|@|$)/g, '$1$2')

  const toRir = (value?: string) => {
    if (value === undefined) return undefined
    const n = Number(value)
    if (n > 10) throw new QuickError(`„${raw.trim()}“: ${atMeans} muss zwischen 0 und 10 liegen.`)
    return atMeans === 'RPE' ? 10 - n : n
  }

  const load = LOAD_SET.exec(text)
  if (load) {
    const [, plus, kg, amount, isSeconds, at] = load
    return {
      [plus ? 'addedWeightKg' : 'weightKg']: Number(kg),
      [isSeconds ? 'seconds' : 'count']: Number(amount),
      rir: toRir(at),
    }
  }

  const plain = PLAIN_SET.exec(text)
  if (plain) {
    const [, amount, isSeconds, at] = plain
    return { [isSeconds ? 'seconds' : 'count']: Number(amount), rir: toRir(at) }
  }

  // Strecke: "50m 120kg 0:48" – Reihenfolge egal, Gewicht und Zeit optional
  const result: Parsed = {}
  for (const part of text.split(/\s+/)) {
    const value = new RegExp(`^(${NUM})(m|kg|s)$`).exec(part)
    const clock = /^(\d+):([0-5]\d)$/.exec(part)
    const [key, number] = value
      ? [({ m: 'distanceM', kg: 'weightKg', s: 'seconds' } as const)[value[2] as 'm' | 'kg' | 's'], Number(value[1])]
      : clock
        ? (['seconds', Number(clock[1]) * 60 + Number(clock[2])] as const)
        : ([undefined, 0] as const)
    if (!key || result[key] !== undefined) throw new QuickError(`„${raw.trim()}“ verstehe ich nicht.`)
    result[key] = number
  }
  if (result.distanceM === undefined) throw new QuickError(`„${raw.trim()}“ verstehe ich nicht.`)
  return result
}

/** Prüft, ob die Eingabe zur Messart passt. Lieber ablehnen als raten. */
function fitToMeasureType(p: Parsed, type: MeasureType, raw: string): SetValues {
  const fail = (hint: string): never => {
    throw new QuickError(`„${raw.trim()}“ passt nicht zu dieser Übung. ${hint}`)
  }
  const { weightKg, addedWeightKg, count, seconds, distanceM, rir } = p
  if (count === 0) fail('Mindestens 1 Wiederholung.')

  switch (type) {
    case 'weight':
      if (weightKg === undefined || count === undefined) return fail('Beispiel: 180x8@2')
      return { weightKg, reps: count, rir }
    case 'bodyweight':
      if (count === undefined || weightKg !== undefined) return fail('Beispiel: 8@1 oder mit Zusatzgewicht +20x8@2')
      return { addedWeightKg, reps: count, rir }
    case 'isometric':
      if (seconds === undefined || weightKg !== undefined || distanceM !== undefined) {
        return fail('Beispiel: 30s@2 oder mit Zusatzgewicht +10x30s')
      }
      return { addedWeightKg, seconds, rir }
    case 'skill':
      if (weightKg !== undefined || addedWeightKg !== undefined || distanceM !== undefined) {
        return fail('Beispiel: 20s@2 oder 5@2')
      }
      return { reps: count, seconds, rir }
    case 'plyo':
      if (count === undefined || weightKg !== undefined || rir !== undefined) return fail('Beispiel: 5 oder +10x5')
      return { addedWeightKg, contacts: count }
    case 'distance':
      if (distanceM === undefined) return fail('Beispiel: 50m 120kg 0:48')
      return { distanceM, weightKg, seconds }
    case 'time':
      if (seconds === undefined || weightKg !== undefined || addedWeightKg !== undefined || distanceM !== undefined || rir !== undefined) {
        return fail('Beispiel: 60s')
      }
      return { seconds }
  }
}

/** Liest z. B. "180x8@2; 180x7@1". Ist ein Teil unklar, wird nichts übernommen. */
export function parseQuickEntry(input: string, type: MeasureType, atMeans: 'RIR' | 'RPE'): QuickResult {
  const parts = input.split(/[;\n]/).filter((p) => p.trim())
  if (parts.length === 0) return { ok: false, error: 'Bitte etwas eingeben, z. B. 180x8@2' }
  try {
    const sets = parts.map((part) => {
      const values = fitToMeasureType(parseOne(part, atMeans), type, part)
      return Object.fromEntries(Object.entries(values).filter(([, v]) => v !== undefined)) as SetValues
    })
    return { ok: true, sets }
  } catch (e) {
    if (e instanceof QuickError) return { ok: false, error: e.message }
    throw e
  }
}
