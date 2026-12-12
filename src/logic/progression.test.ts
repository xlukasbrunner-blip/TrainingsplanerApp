import { describe, expect, it } from 'vitest'
import { DEFAULT_WARMUP_SCHEMES } from '../db/defaults'
import type { Exercise, Session, SetEntry, SetValues, Slot } from '../db/types'
import { currentE1rm, sessionE1rm, setE1rm } from './e1rm'
import { formatSuggestion, looksFatigued, outcomeOf, pastUnits, schemeOf, suggest, valuesForSet, type PastUnit } from './progression'
import { percentOf1rm, RIR_TABLE } from './rirTable'
import { parseWarmup, suggestWarmup } from './warmup'

const ex = (p: Partial<Exercise> = {}): Exercise => ({
  id: 'ex', name: 'Hip Thrust', measureType: 'weight', pattern: 'Hüftdominant (Hinge)', muscleFactors: { Gesäß: 1, Hamstrings: 1 },
  unilateral: false, defaultRestSec: 120, defaultProgression: 'double', roundingStepKg: 2.5, isMainLiftForWarmup: false,
  skillLevels: [], notes: '', updatedAt: '', deleted: false, ...p,
})
const slot = (p: Partial<Slot> = {}): Slot => ({
  id: 's1', exerciseId: 'ex', role: 'main', group: 'A', groupOrder: 1, sets: 2, repsMin: 8, repsMax: 10, targetRir: 2,
  restSec: 120, pairRestMode: 'afterEach', notes: '', ...p,
})
let n = 0
const entry = (v: SetValues, setIndex = 0, p: Partial<SetEntry> = {}): SetEntry => ({
  id: `e${n++}`, sessionId: 'a', slotId: 's1', exerciseId: 'ex', role: 'main', setIndex, isWarmup: false,
  completedAt: '', updatedAt: '', deleted: false, ...v, ...p,
})
const unit = (s: Slot, ...sets: SetValues[]): PastUnit => ({ entries: sets.map((v, i) => entry(v, i)), slot: s })
const kg = (weightKg: number, reps: number, rir = 2) => ({ weightKg, reps, rir })

describe('RIR-Tabelle und e1RM', () => {
  it('kennt 13 × 12 Werte und rechnet dein Beispiel', () => {
    expect(RIR_TABLE.flat()).toHaveLength(156)
    expect(percentOf1rm(8, 2)).toBeCloseTo(0.739)
    expect(percentOf1rm(12, 6)).toBeCloseTo(0.516)
    expect(setE1rm(kg(180, 8), ex())).toBeCloseTo(243.57, 1)
  })
  it('rechnet außerhalb der Tabelle nichts', () => {
    expect(percentOf1rm(13, 2)).toBeUndefined()
    expect(percentOf1rm(8, 7)).toBeUndefined()
    expect(setE1rm({ weightKg: 100, reps: 8 }, ex())).toBeUndefined()
  })
  it('rechnet Körpergewicht mit ein und braucht es dafür', () => {
    const dip = ex({ measureType: 'bodyweight' })
    expect(setE1rm({ addedWeightKg: 20, reps: 8, rir: 2 }, dip, 80)).toBeCloseTo(100 / 0.739)
    expect(setE1rm({ addedWeightKg: 20, reps: 8, rir: 2 }, dip)).toBeUndefined()
  })
  it('nimmt den besten Satz, bei L/R die schwächere Seite', () => {
    expect(sessionE1rm([entry(kg(100, 1, 0)), entry(kg(110, 1, 0), 1)], ex())).toBeCloseTo(110)
    expect(sessionE1rm([entry(kg(50, 1, 0), 0, { side: 'L' }), entry(kg(45, 1, 0), 0, { side: 'R' })], ex())).toBeCloseTo(45)
  })
  it('dämpft Ausreißer auf ±5 %', () => {
    const s = (w: number) => [entry(kg(w, 1, 0))]
    expect(currentE1rm([s(100), s(150)], ex())).toBeCloseTo(105)
    expect(currentE1rm([s(100), s(50)], ex())).toBeCloseTo(95)
    expect(currentE1rm([s(100), s(103)], ex())).toBeCloseTo(103)
  })
})

describe('RIR-Progression', () => {
  it('schlägt Mitte und Spanne vor', () => {
    const s = suggest({ slot: slot(), exercise: ex(), past: [unit(slot(), kg(180, 8))] })
    expect(s.valuesFor(0)).toEqual({ weightKg: 180, reps: 8, rir: 2 })
    expect(s.loadRange).toEqual([175, 182.5])
    expect(formatSuggestion(s, slot({ sets: 3 }), ex(), 'RIR')).toBe('3 × 8 · RIR 2 · 175–182,5 kg')
  })
  it('wird bei sinkendem Ziel-RIR schwerer', () => {
    const s = suggest({ slot: slot({ targetRir: 1 }), exercise: ex(), past: [unit(slot(), kg(180, 8))] })
    expect(s.valuesFor(0).weightKg).toBe(185)
  })
  it('nutzt einen geplanten RIR-Bereich als Spanne', () => {
    const s = suggest({ slot: slot({ targetRir: 0, targetRirMax: 1 }), exercise: ex({ roundingStepKg: 1 }), past: [unit(slot(), kg(100, 1, 0))] })
    expect(s.loadRange).toEqual([76, 79])
    expect(s.valuesFor(0)).toEqual({ weightKg: 77, reps: 8, rir: 0.5 })
  })
  it('zieht bei Körpergewicht das Körpergewicht ab', () => {
    const dip = ex({ measureType: 'bodyweight' })
    const past = [unit(slot(), { addedWeightKg: 20, reps: 8, rir: 2 })]
    expect(suggest({ slot: slot(), exercise: dip, past, bodyweightKg: 80 }).valuesFor(0).addedWeightKg).toBe(20)
    expect(suggest({ slot: slot(), exercise: dip, past }).reason).toMatch(/Körpergewicht/)
  })
  it('weicht ohne e1RM auf Double Progression aus', () => {
    const s15 = slot({ repsMin: 15, repsMax: 20 })
    const s = suggest({ slot: s15, exercise: ex(), past: [unit(s15, kg(50, 15), kg(50, 15))] })
    expect(s.loadRange).toBeUndefined()
    expect(s.valuesFor(0)).toMatchObject({ weightKg: 50, reps: 16 })
  })
  it('erfindet beim ersten Mal kein Gewicht', () => {
    const s = suggest({ slot: slot({ targetRir: 3, targetRirMax: 4 }), exercise: ex(), past: [] })
    expect(s.valuesFor(0).weightKg).toBeUndefined()
    expect(s.reason).toContain('RIR 3–4')
  })
})

describe('Lastprogression', () => {
  const s = slot({ progression: 'load' })
  const next = (...past: PastUnit[]) => suggest({ slot: s, exercise: ex(), past }).valuesFor(0).weightKg
  const missed = (w: number) => unit(s, kg(w, 8), kg(w, 7))

  it('steigert, wenn alles geschafft ist', () => expect(next(unit(s, kg(100, 8), kg(100, 8)))).toBe(102.5))
  it('wiederholt, wenn es schwerer war als geplant', () => {
    const hard = unit(s, kg(100, 8, 2), kg(100, 8, 1))
    expect(outcomeOf(hard, 'weight')).toBe('hard')
    expect(next(hard)).toBe(100)
    expect(next(hard, hard)).toBe(100)
  })
  it('wiederholt, wenn Sätze fehlen oder leichter waren', () => {
    expect(next(unit(s, kg(100, 8)))).toBe(100)
    expect(next(unit(s, kg(100, 8), kg(90, 8)))).toBe(100)
  })
  it('wiederholt nach einem und senkt nach zwei Fehlversuchen', () => {
    expect(next(missed(100))).toBe(100)
    expect(next(missed(100), missed(100))).toBe(92.5)
    expect(next(missed(100), missed(100), missed(92.5))).toBe(92.5)
  })
  it('steigert nur einmal pro Mikrozyklus', () => {
    const past = [{ ...unit(s, kg(100, 8), kg(100, 8)), mesoId: 'm', microIndex: 1 }]
    expect(suggest({ slot: s, exercise: ex(), past, mesoId: 'm', microIndex: 1 }).valuesFor(0).weightKg).toBe(100)
    expect(suggest({ slot: s, exercise: ex(), past, mesoId: 'm', microIndex: 2 }).valuesFor(0).weightKg).toBe(102.5)
  })
})

describe('Double Progression', () => {
  const s = slot({ role: 'assist', progression: 'double' })
  const run = (...sets: SetValues[]) => suggest({ slot: s, exercise: ex(), past: [unit(s, ...sets)] })
  it('steigert erst Wiederholungen, dann Gewicht', () => {
    const a = run(kg(50, 10), kg(50, 8))
    expect([a.valuesFor(0), a.valuesFor(1)]).toEqual([kg(50, 10), kg(50, 9)])
    expect(run(kg(50, 10), kg(50, 10)).valuesFor(0)).toEqual(kg(52.5, 8))
  })
  it('wiederholt bei zu wenig RIR oder verfehlter Untergrenze', () => {
    expect(run(kg(50, 10, 1), kg(50, 10, 1)).valuesFor(0)).toEqual(kg(50, 10))
    expect(run(kg(50, 8), kg(50, 6)).valuesFor(1)).toEqual(kg(50, 8))
  })
})

describe('Zeit, Stufen, Volumen, Plyo', () => {
  it('verlängert Haltezeiten bis zum Ziel, dann Zusatzgewicht', () => {
    const iso = ex({ measureType: 'isometric', defaultProgression: 'time' })
    const s = slot({ role: 'assist', repsMin: undefined, repsMax: undefined, seconds: 20, secondsMax: 30 })
    const run = (sec: number) => suggest({ slot: s, exercise: iso, past: [unit(s, { seconds: sec, rir: 2 }, { seconds: sec, rir: 2 })] }).valuesFor(0)
    expect(run(20).seconds).toBe(23)
    expect(run(29).seconds).toBe(30)
    expect(run(30)).toMatchObject({ seconds: 20, addedWeightKg: 2.5 })
  })
  it('schlägt nach zweimal Ziel die nächste Stufe vor', () => {
    const skill = ex({ measureType: 'skill', defaultProgression: 'level', skillLevels: ['Tuck', 'Straddle'] })
    const s = slot({ unit: 'seconds', seconds: 10, secondsMax: 15 })
    const hit = (skillLevel: string, seconds = 15) => unit(s, { skillLevel, seconds, rir: 2 }, { skillLevel, seconds, rir: 2 })
    const run = (...past: PastUnit[]) => suggest({ slot: s, exercise: skill, past }).valuesFor(0)
    expect(run(hit('Tuck'))).toMatchObject({ skillLevel: 'Tuck', seconds: 15 })
    expect(run(hit('Tuck'), hit('Tuck'))).toMatchObject({ skillLevel: 'Straddle', seconds: 10 })
    expect(run(hit('Tuck'), hit('Straddle'))).toMatchObject({ skillLevel: 'Straddle', seconds: 15 })
    expect(run(hit('Straddle'), hit('Straddle')).skillLevel).toBe('Straddle')
    expect(run(hit('Tuck', 10))).toMatchObject({ skillLevel: 'Tuck', seconds: 12 })
  })
  it('hält bei Plyo die Kontakte niedrig und zeigt die Bestmarke', () => {
    const s = slot({ repsMin: 5, repsMax: 5 })
    const out = suggest({ slot: s, exercise: ex({ measureType: 'plyo' , defaultProgression: 'plyo' }), past: [unit(s, { contacts: 5, heightCm: 60 }, { contacts: 5, heightCm: 62 })] })
    expect(out.valuesFor(0)).toMatchObject({ contacts: 5, heightCm: 62 })
  })
  it('folgt bei Volumen der Double Progression und bei "Keine" dem letzten Mal', () => {
    const past = [unit(slot(), kg(50, 8), kg(50, 8))]
    expect(suggest({ slot: slot({ progression: 'volume' }), exercise: ex(), past }).valuesFor(0)).toEqual(kg(50, 9))
    expect(suggest({ slot: slot({ progression: 'none' }), exercise: ex(), past }).valuesFor(0)).toEqual(kg(50, 8))
  })
  it('macht Deload leichter', () => {
    const s = slot({ progression: 'load', targetRir: 4 })
    const out = suggest({ slot: s, exercise: ex(), past: [unit(slot(), kg(100, 8), kg(100, 8))], microKind: 'deload' })
    expect(out.valuesFor(0)).toEqual(kg(90, 8, 4))
  })
})

describe('Auswahl und Verlauf', () => {
  it('wählt das Schema in der richtigen Reihenfolge', () => {
    expect(schemeOf(slot(), ex())).toBe('rir')
    expect(schemeOf(slot({ role: 'assist' }), ex())).toBe('double')
    expect(schemeOf(slot({ progression: 'load' }), ex())).toBe('load')
    expect(schemeOf(slot(), ex({ measureType: 'skill', defaultProgression: 'level' }))).toBe('level')
  })
  it('trennt Rollen und lässt Deload, Aufwärmen und spätere Einheiten weg', () => {
    const session = (id: string, startedAt: string, p: Partial<Session> = {}) => [id, { id, startedAt, deleted: false, slots: [slot()], ...p } as Session] as const
    const sessions = new Map([
      session('a', '2026-01-01'), session('b', '2026-01-02'), session('c', '2026-01-03', { microKind: 'deload' }),
      session('jetzt', '2026-01-04'), session('später', '2026-01-05'),
    ])
    const entries = [
      entry(kg(110, 8), 0, { sessionId: 'b' }), entry(kg(100, 8), 0, { sessionId: 'a' }),
      entry(kg(60, 8), 0, { sessionId: 'b', isWarmup: true }), entry(kg(50, 8), 0, { sessionId: 'a', role: 'assist' }),
      entry(kg(90, 8), 0, { sessionId: 'c' }), entry(kg(120, 8), 0, { sessionId: 'später' }),
    ]
    expect(pastUnits(entries, sessions, slot(), 'jetzt', '2026-01-04').map((u) => u.entries.map((e) => e.weightKg))).toEqual([[100], [110]])
  })
  it('übernimmt ein heute geändertes Gewicht für die nächsten Sätze', () => {
    const s = suggest({ slot: slot(), exercise: ex(), past: [unit(slot(), kg(180, 8))] })
    expect(valuesForSet(s, [entry(kg(170, 8, 1))], 1)).toEqual({ weightKg: 170, addedWeightKg: undefined, skillLevel: undefined, reps: 8, rir: 2 })
  })
  it('erkennt Ermüdung nur bei zweimal sinkender RIR und gleichem Gewicht', () => {
    const u = (w: number, rir: number) => unit(slot(), kg(w, 8, rir))
    expect(looksFatigued([u(100, 3), u(100, 2), u(100, 1)], 'weight')).toBe(true)
    expect(looksFatigued([u(100, 3), u(100, 3), u(100, 1)], 'weight')).toBe(false)
    expect(looksFatigued([u(95, 3), u(100, 2), u(100, 1)], 'weight')).toBe(false)
  })
})

describe('Aufwärmsätze', () => {
  const base = { schemes: DEFAULT_WARMUP_SCHEMES, barKg: 20, earlier: [] as Exercise[] }
  const bar = ex({ isMainLiftForWarmup: true })
  it('folgt der Tabelle', () => {
    expect(suggestWarmup({ ...base, slot: slot({ repsMin: 5 }), exercise: bar, firstWorkKg: 100 }))
      .toEqual([{ weightKg: 50, reps: 5 }, { weightKg: 70, reps: 3 }, { weightKg: 85, reps: 2 }])
    expect(suggestWarmup({ ...base, slot: slot(), exercise: bar, firstWorkKg: 100 })).toEqual([{ weightKg: 50, reps: 5 }, { weightKg: 75, reps: 3 }])
  })
  it('geht nicht unter die Stange und nicht ans Arbeitsgewicht', () => {
    expect(suggestWarmup({ ...base, slot: slot(), exercise: bar, firstWorkKg: 30 })).toEqual([{ weightKg: 20, reps: 5 }, { weightKg: 22.5, reps: 3 }])
    expect(suggestWarmup({ ...base, slot: slot(), exercise: bar, firstWorkKg: 20 })).toEqual([])
  })
  it('lässt Assistenz weg, wenn der Muskel schon warm ist', () => {
    const a = slot({ role: 'assist' })
    expect(suggestWarmup({ ...base, slot: a, exercise: ex(), firstWorkKg: 50 })).toEqual([{ weightKg: 30, reps: 6 }])
    expect(suggestWarmup({ ...base, slot: a, exercise: ex(), firstWorkKg: 50, earlier: [ex()] })).toEqual([])
    expect(suggestWarmup({ ...base, slot: slot(), exercise: ex({ measureType: 'bodyweight' }), firstWorkKg: 50 })).toEqual([])
  })
  it('liest das Schema aus den Einstellungen', () => {
    expect(parseWarmup('50x5; 75%x3')).toEqual([{ percent: 50, reps: 5 }, { percent: 75, reps: 3 }])
    expect(parseWarmup('')).toEqual([])
    expect(parseWarmup('50')).toBeUndefined()
  })
})
