import { describe, expect, it } from 'vitest'
import { DEFAULT_GOAL_PRESETS as presets } from '../db/defaults'
import type { DayTemplate, Exercise, Mesocycle, Session, Slot } from '../db/types'
import { defaultRirPlan, microsOf, planDays, progressOf, skipKey } from './cycle'
import { planHints, rotationGrid, sortSlots } from './planning'

const ex = (id: string, p: Partial<Exercise> = {}) => [id, {
  id, name: id, measureType: 'weight', pattern: 'Horizontales Drücken', muscleFactors: { Brust: 1 }, defaultProgression: 'double', skillLevels: [], ...p,
} as Exercise] as const
const exercises = new Map([
  ex('bank'), ex('fliegend', { defaultProgression: 'volume' }),
  ex('handstand', { measureType: 'skill', pattern: 'Skill', muscleFactors: {} }),
  ex('sprung', { measureType: 'plyo', pattern: 'Plyo/Sprung', muscleFactors: {} }),
  ex('curl', { pattern: 'Arm-Isolation', muscleFactors: { Bizeps: 1 } }),
  ex('bauch', { pattern: 'Core', muscleFactors: { Core: 1 } }),
  ex('dehnen', { measureType: 'time', pattern: 'Mobility/Dehnung', muscleFactors: {} }),
])
const slot = (exerciseId: string, p: Partial<Slot> = {}): Slot => ({
  id: exerciseId, exerciseId, role: 'assist', group: exerciseId, groupOrder: 1, sets: 4, repsMin: 8, repsMax: 12, targetRir: 2,
  restSec: 90, pairRestMode: 'afterEach', notes: '', ...p,
})
const day = (id: string, ...slots: Slot[]): DayTemplate => ({ id, name: id, order: 0, slots, updatedAt: '', deleted: false, mesoId: 'm' })
const meso = (p: Partial<Mesocycle> = {}): Mesocycle => ({
  id: 'm', name: 'Block', order: 0, goal: 'muscle', level: 'F', numBuildMicros: 4, hasIntroMicro: true, hasDeloadMicro: true,
  defaultProgression: 'rir', rirPlan: [3, 2, 2, 1], skippedDays: [], status: 'active', updatedAt: '', deleted: false, ...p,
})

describe('Aufbau eines Mesozyklus', () => {
  it('reiht Intro, Aufbau und Deload', () => {
    expect(microsOf(meso()).map((m) => m.label)).toEqual(['Intro', 'Aufbau 1 von 4', 'Aufbau 2 von 4', 'Aufbau 3 von 4', 'Aufbau 4 von 4', 'Deload'])
    expect(microsOf(meso({ hasIntroMicro: false, hasDeloadMicro: false, numBuildMicros: 3 }))).toHaveLength(3)
  })
  it('lässt das Ziel-RIR im Zielbereich enden', () => {
    expect(defaultRirPlan(presets.muscle.F, 4)).toEqual([3, 2, 2, 1])
    expect(defaultRirPlan(presets.strength.F, 3)).toEqual([3, 2, 1])
    expect(defaultRirPlan(presets.neural.F, 4)).toEqual([2, 2, 1, 1])
  })
  it('plant Sätze und RIR je Mikrozyklus', () => {
    const days = [day('t', slot('bank', { role: 'main' }), slot('fliegend'))]
    const table = microsOf(meso()).map((m) => planDays(meso(), days, exercises, presets, m)[0].slots.map((s) => [s.sets, s.targetRir]))
    expect(table).toEqual([
      [[3, 3], [3, 3]], [[4, 3], [4, 2]], [[4, 2], [5, 2]], [[4, 2], [6, 2]], [[4, 1], [7, 2]], [[2, 3], [4, 4]],
    ])
  })
  it('stoppt die Volumenprogression an der Obergrenze', () => {
    const days = [day('t', slot('bank', { sets: 9 }), slot('fliegend', { sets: 10 }))]
    expect(planDays(meso(), days, exercises, presets, microsOf(meso())[4])[0].slots[1].sets).toBe(11)
  })
})

describe('Nächster Tag', () => {
  const days = [day('a'), day('b')]
  const done = (microIndex: number, dayTemplateId: string) => ({ mesoId: 'm', microIndex, dayTemplateId, endedAt: 'x', deleted: false }) as Session
  const at = (sessions: Session[], m = meso()) => {
    const p = progressOf(m, days, sessions)
    return [p.micro?.index, p.openDays.map((d) => d.id).join('')]
  }
  it('durchläuft Tage unabhängig vom Kalender', () => {
    expect(at([])).toEqual([0, 'ab'])
    expect(at([done(0, 'a')])).toEqual([0, 'b'])
    expect(at([done(0, 'b')])).toEqual([0, 'a'])
    expect(at([done(0, 'a'), done(0, 'b')])).toEqual([1, 'ab'])
  })
  it('berücksichtigt übersprungene Tage und laufende Trainings', () => {
    expect(at([done(0, 'a')], meso({ skippedDays: [skipKey(0, 'b')] }))).toEqual([1, 'ab'])
    expect(at([{ ...done(0, 'a'), endedAt: undefined }])).toEqual([0, 'ab'])
  })
  it('meldet das Ende des Blocks', () => expect(at([done(5, 'a'), done(5, 'b')])).toEqual([undefined, '']))
})

describe('Planungshilfen', () => {
  it('rotiert Main und Assist', () => {
    expect(rotationGrid(3, 3)).toEqual([['main', 'assist', 'assist'], ['assist', 'main', 'assist'], ['assist', 'assist', 'main']])
  })
  it('sortiert nach Frische und hält Paare zusammen', () => {
    const slots = [
      slot('dehnen'), slot('bauch'), slot('curl'), slot('fliegend', { group: 'P' }), slot('handstand', { group: 'P', groupOrder: 2 }),
      slot('bank', { role: 'main' }), slot('sprung'),
    ]
    expect(sortSlots(slots, exercises).map((s) => `${s.group}${s.groupOrder}:${s.exerciseId}`)).toEqual([
      'A1:fliegend', 'A2:handstand', 'B1:sprung', 'C1:bank', 'D1:curl', 'E1:bauch', 'F1:dehnen',
    ])
  })
  it('gibt Hinweise zu Volumen, Frequenz, Einheit und Intensität', () => {
    const hints = (sets: number, reps = 8) => {
      const days = [day('Push', slot('bank', { role: 'main', sets, repsMin: reps }))]
      return planHints(days, days, exercises, () => presets.muscle.F, 10).join('\n')
    }
    expect(hints(6)).toMatch(/Unter 10 Sätzen.*Brust 6/)
    expect(hints(6)).toMatch(/Tage pro Muster, Ziel mindestens 2: Horizontales Drücken 1/)
    expect(hints(21)).toMatch(/Über 20 Sätzen.*Brust 21/)
    expect(hints(11)).toMatch(/Push: über 10 Sätze/)
    expect(hints(6, 12)).toMatch(/etwa 63 %/)
    expect(hints(6, 8)).not.toMatch(/Maximalkraft/)
  })
})
