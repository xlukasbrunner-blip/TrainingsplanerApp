import { defaultRirPlan, planDays, skipKey, type Micro } from '../logic/cycle'
import { db, getSettings, newId, now, startSession } from './db'
import { type DayTemplate, type Goal, GOALS, type Mesocycle, type Progression, type Session, type Slot } from './types'

const exerciseMap = async () => new Map((await db.exercises.toArray()).map((e) => [e.id, e]))

export async function createMeso(goal: Goal, macroId?: string): Promise<string> {
  const { goalPresets } = await getSettings()
  const order = Math.max(0, ...(await db.mesocycles.toArray()).map((m) => m.order)) + 1
  const id = newId()
  await db.mesocycles.add({
    id, name: `Block ${GOALS[goal]}`, order, goal, level: 'F', ...(macroId && { macroId }),
    numBuildMicros: 4, hasIntroMicro: true, hasDeloadMicro: true, defaultProgression: 'rir',
    rirPlan: defaultRirPlan(goalPresets[goal].F, 4), skippedDays: [], status: 'planned', updatedAt: now(), deleted: false,
  })
  return id
}

/** Ein Makrozyklus ist eine Reihe von Blöcken; die Schwerpunkte stehen in den Blöcken selbst. */
export async function createMacro(name: string, goals: Goal[]) {
  await db.transaction('rw', db.macrocycles, db.mesocycles, db.settings, async () => {
    const id = newId()
    await db.macrocycles.add({ id, name, startDate: now().slice(0, 10), updatedAt: now(), deleted: false })
    for (const goal of goals) await createMeso(goal, id)
  })
}

/** Löscht nur die Klammer. Die Blöcke bleiben als einzelne Blöcke erhalten. */
export async function deleteMacro(id: string) {
  await db.transaction('rw', db.macrocycles, db.mesocycles, async () => {
    await db.macrocycles.update(id, { deleted: true, updatedAt: now() })
    await db.mesocycles.filter((m) => m.macroId === id).modify({ macroId: undefined, updatedAt: now() })
  })
}

export async function deleteMeso(id: string) {
  await db.transaction('rw', db.mesocycles, db.dayTemplates, async () => {
    await db.mesocycles.update(id, { deleted: true, status: 'done', updatedAt: now() })
    await db.dayTemplates.filter((d) => d.mesoId === id).modify({ deleted: true, updatedAt: now() })
  })
}

/** Es läuft immer höchstens ein Block. Ein anderer laufender wird pausiert; sein Fortschritt bleibt. */
export async function activateMeso(id: string) {
  await db.transaction('rw', db.mesocycles, async () => {
    await db.mesocycles.filter((m) => m.status === 'active' && m.id !== id).modify({ status: 'planned', updatedAt: now() })
    await db.mesocycles.update(id, { status: 'active', updatedAt: now() })
  })
}

export const finishMeso = (id: string) => db.mesocycles.update(id, { status: 'done', updatedAt: now() })

/** Hängt Tage an einen Block an. Kopien mit neuen IDs, die Originale bleiben unverändert. */
export async function addDaysToMeso(mesoId: string, days: { name: string; slots: Slot[] }[]) {
  await db.transaction('rw', db.dayTemplates, async () => {
    const existing = await db.dayTemplates.filter((d) => d.mesoId === mesoId).toArray()
    let order = Math.max(-1, ...existing.map((d) => d.order)) + 1
    for (const { name, slots } of days) {
      await db.dayTemplates.add({
        id: newId(), name, order: order++, mesoId, updatedAt: now(), deleted: false,
        slots: structuredClone(slots).map((s) => ({ ...s, id: newId() })),
      })
    }
  })
}

/** Tauscht die Reihenfolge zweier Nachbarn. */
export async function moveDay(days: DayTemplate[], i: number, direction: -1 | 1) {
  const order = [...days]
  ;[order[i], order[i + direction]] = [order[i + direction], order[i]]
  await db.transaction('rw', db.dayTemplates, async () => {
    for (const [k, d] of order.entries()) if (d.order !== k) await db.dayTemplates.update(d.id, { order: k, updatedAt: now() })
  })
}

export async function startMesoDay(meso: Mesocycle, days: DayTemplate[], day: DayTemplate, micro: Micro): Promise<string> {
  const planned = planDays(meso, days, await exerciseMap(), (await getSettings()).goalPresets, micro)
  return startSession(day, { slots: planned.find((d) => d.id === day.id)!.slots, mesoId: meso.id, microIndex: micro.index, microKind: micro.kind })
}

export const skipDay = (meso: Mesocycle, micro: Micro, dayId: string) =>
  db.mesocycles.update(meso.id, { skippedDays: [...meso.skippedDays, skipKey(micro.index, dayId)], updatedAt: now() })

export const undoSkip = (meso: Mesocycle) =>
  db.mesocycles.update(meso.id, { skippedDays: meso.skippedDays.slice(0, -1), updatedAt: now() })

/** Schema im Training wechseln: gilt sofort und für alle weiteren Einheiten dieses Tages. */
export async function changeScheme(session: Session, slotId: string, progression: Progression, micro?: Micro) {
  const exercises = await exerciseMap()
  const { goalPresets } = await getSettings()
  await db.transaction('rw', db.sessions, db.dayTemplates, db.mesocycles, async () => {
    const day = await db.dayTemplates.get(session.dayTemplateId)
    const meso = session.mesoId ? await db.mesocycles.get(session.mesoId) : undefined
    let changes: Partial<Slot> = { progression }
    if (day?.slots.some((s) => s.id === slotId)) {
      const slots = day.slots.map((s) => (s.id === slotId ? { ...s, progression } : s))
      await db.dayTemplates.update(day.id, { slots, updatedAt: now() })
      if (meso && micro) {
        // Im Block hängen auch Sätze und Ziel-RIR am Schema
        const days = await db.dayTemplates.filter((d) => d.mesoId === meso.id && !d.deleted).toArray()
        const planned = planDays(meso, days, exercises, goalPresets, micro).flatMap((d) => d.slots).find((s) => s.id === slotId)
        if (planned) changes = { progression, sets: planned.sets, targetRir: planned.targetRir, targetRirMax: planned.targetRirMax }
      }
    }
    const current = await db.sessions.get(session.id)
    if (current) {
      await db.sessions.update(session.id, { slots: current.slots.map((s) => (s.id === slotId ? { ...s, ...changes } : s)), updatedAt: now() })
    }
  })
}
