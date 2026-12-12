import { describe, expect, it } from 'vitest'
import type { Exercise, SetEntry, Slot } from '../db/types'
import { countWorkSets, formatSet, formatTarget, lastTime, prefill, volumePerMuscle } from './sets'
import { moveSlot, relabel, restAfterSet, toggleLink } from './slots'

const slot = (p: Partial<Slot> = {}): Slot => ({
  id: 's1', exerciseId: 'ex', role: 'main', group: 'A', groupOrder: 1, sets: 3, restSec: 120,
  pairRestMode: 'afterEach', notes: '', ...p,
})
let n = 0
const entry = (p: Partial<SetEntry> = {}): SetEntry => ({
  id: `e${n++}`, sessionId: 'alt', slotId: 's1', exerciseId: 'ex', role: 'main', setIndex: 0, isWarmup: false,
  completedAt: '2026-01-01T10:00:00Z', updatedAt: '', deleted: false, ...p,
})
const exercise = { id: 'ex', measureType: 'weight', skillLevels: [] as string[] } as Exercise

describe('Volumen', () => {
  const factors = () => ({ Brust: 1, Trizeps: 0.7 })
  it('zählt Arbeitssätze × Faktor, ohne Aufwärmen und Gelöschtes', () => {
    const entries = [
      entry({ setIndex: 0 }), entry({ setIndex: 1 }),
      entry({ setIndex: 0, isWarmup: true }), entry({ setIndex: 2, deleted: true }),
    ]
    expect(volumePerMuscle(entries, factors)).toEqual([['Brust', 2], ['Trizeps', 1.4]])
  })
  it('zählt links + rechts als einen Satz', () => {
    expect(countWorkSets([entry({ side: 'L' }), entry({ side: 'R' }), entry({ setIndex: 1, side: 'L' })])).toBe(2)
  })
})

describe('Letztes Mal', () => {
  const late = '2026-03-01T00:00:00Z'
  it('nimmt die jüngste frühere Einheit in derselben Rolle', () => {
    const entries = [
      entry({ sessionId: 'a', weightKg: 100 }),
      entry({ sessionId: 'b', weightKg: 110, setIndex: 1, completedAt: '2026-02-01T10:05:00Z' }),
      entry({ sessionId: 'b', weightKg: 105, setIndex: 0, completedAt: '2026-02-01T10:00:00Z' }),
      entry({ sessionId: 'c', role: 'assist', weightKg: 60, completedAt: '2026-02-10T10:00:00Z' }),
      entry({ sessionId: 'heute', weightKg: 120, completedAt: '2026-02-20T10:00:00Z' }),
    ]
    expect(lastTime(entries, slot(), 'heute', late).map((e) => e.weightKg)).toEqual([105, 110])
  })
  it('ignoriert spätere Einheiten, Aufwärmsätze und Gelöschtes', () => {
    const entries = [
      entry({ completedAt: '2026-05-01T10:00:00Z' }), entry({ isWarmup: true }), entry({ deleted: true }),
    ]
    expect(lastTime(entries, slot(), 'heute', late)).toEqual([])
  })
})

describe('Vorausfüllung', () => {
  const last = [entry({ setIndex: 0, weightKg: 100, reps: 8, rir: 4 }), entry({ setIndex: 1, weightKg: 95, reps: 9 })]
  it('nimmt den gleichen Satz vom letzten Mal und das geplante RIR', () => {
    expect(prefill(slot({ targetRir: 2 }), exercise, last, [], 0)).toMatchObject({ weightKg: 100, reps: 8, rir: 2 })
  })
  it('nimmt für zusätzliche Sätze den letzten Satz', () => {
    expect(prefill(slot(), exercise, last, [], 4)).toMatchObject({ weightKg: 95, reps: 9 })
  })
  it('nimmt ohne letztes Mal den vorigen Satz von heute, sonst den Plan', () => {
    expect(prefill(slot(), exercise, [], [entry({ weightKg: 80, reps: 10 })], 1)).toMatchObject({ weightKg: 80, reps: 10 })
    expect(prefill(slot({ repsMin: 8, repsMax: 12 }), exercise, [], [], 0)).toEqual({ reps: 8, rir: undefined })
  })
})

describe('Anzeige', () => {
  it('schreibt Sätze und Soll kompakt', () => {
    expect(formatSet({ weightKg: 82.5, reps: 8, rir: 1.5 }, 'weight')).toBe('82,5x8@1,5')
    expect(formatSet({ weightKg: 180, reps: 8, rir: 2 }, 'weight', 'RPE')).toBe('180x8@8')
    expect(formatSet({ distanceM: 50, weightKg: 120, seconds: 48 }, 'distance')).toBe('50m 120kg 0:48')
    expect(formatTarget(slot({ repsMin: 8, repsMax: 10, targetRir: 2 }), 'weight')).toBe('3 × 8–10 · RIR 2')
    expect(formatTarget(slot({ seconds: 20, secondsMax: 30, targetRir: 1, targetRirMax: 3 }), 'skill')).toBe('3 × 20–30 s · RIR 1–3')
  })
})

describe('Paare', () => {
  const names = (slots: Slot[]) => slots.map((s) => `${s.group}${s.groupOrder}:${s.id}`)
  const three = [slot({ id: 'x', group: 'A' }), slot({ id: 'y', group: 'B' }), slot({ id: 'z', group: 'C' })]

  it('verbindet und trennt', () => {
    const linked = toggleLink(three, 1)
    expect(names(linked)).toEqual(['A1:x', 'A2:y', 'B1:z'])
    expect(names(toggleLink(linked, 1))).toEqual(['A1:x', 'B1:y', 'C1:z'])
  })
  it('verschiebt Übungen, ohne Paare zu zerreißen', () => {
    expect(names(moveSlot(toggleLink(three, 1), 2, -1))).toEqual(['A1:x', 'A2:z', 'B1:y'])
  })
  it('benennt nach dem Löschen neu', () => {
    expect(names(relabel(toggleLink(three, 1).slice(1)))).toEqual(['A1:y', 'B1:z'])
  })
})

describe('Pause nach dem Satz', () => {
  const a1 = slot({ id: 'a1', groupOrder: 1, sets: 4, restSec: 60, pairRestMode: 'afterRound' })
  const a2 = slot({ id: 'a2', groupOrder: 2, sets: 3, restSec: 120, pairRestMode: 'afterRound' })
  const rest = (s: Slot, setIndex: number, otherSideOpen = false) =>
    restAfterSet({ slot: s, slots: [a1, a2], setIndex, isWarmup: false, otherSideOpen, plannedSets: (x) => x.sets })

  it('wartet bei "nach dem Durchgang" auf die zweite Übung', () => {
    expect(rest(a1, 0)).toBeUndefined()
    expect(rest(a2, 0)).toBe(120)
  })
  it('startet, wenn der Partner keinen Satz mehr hat', () => expect(rest(a1, 3)).toBe(60))
  it('startet nach der ersten Seite immer', () => expect(rest(a1, 0, true)).toBe(60))
  it('startet bei "nach jeder Übung" sofort', () => expect(rest({ ...a1, pairRestMode: 'afterEach' }, 0)).toBe(60))
})
