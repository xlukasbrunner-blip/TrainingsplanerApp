import Dexie, { type Table } from 'dexie'
import { DEFAULT_SETTINGS } from './defaults'
import type { DayTemplate, Exercise, Macrocycle, Mesocycle, MicroKind, Session, SetEntry, Settings, Slot } from './types'

class TrainingDb extends Dexie {
  exercises!: Table<Exercise, string>
  dayTemplates!: Table<DayTemplate, string>
  sessions!: Table<Session, string>
  setEntries!: Table<SetEntry, string>
  settings!: Table<Settings, string>
  macrocycles!: Table<Macrocycle, string>
  mesocycles!: Table<Mesocycle, string>

  constructor() {
    super('trainingsplaner')
    // Bei Änderungen am Aufbau: neue Versionsnummer mit .upgrade() ergänzen, diese hier nie ändern.
    this.version(1).stores({
      exercises: 'id',
      dayTemplates: 'id',
      sessions: 'id, startedAt',
      setEntries: 'id, sessionId, exerciseId',
      settings: 'id',
    })
    // Phase 2: nur neue Tabellen, vorhandene Daten bleiben unberührt
    this.version(2).stores({ macrocycles: 'id', mesocycles: 'id' })
  }
}

export const db = new TrainingDb()

export const newId = () => crypto.randomUUID()
export const now = () => new Date().toISOString()

export async function getSettings(): Promise<Settings> {
  return { ...DEFAULT_SETTINGS, ...(await db.settings.get('settings')) }
}

export async function saveSettings(changes: Partial<Settings>) {
  await db.transaction('rw', db.settings, async () => {
    await db.settings.put({ ...(await getSettings()), ...changes, id: 'settings', updatedAt: now() })
  })
}

/** Startet ein Training. Im Mesozyklus mit dem Soll des jeweiligen Mikrozyklus. */
export async function startSession(
  day: DayTemplate, cycle?: { slots: Slot[]; mesoId: string; microIndex: number; microKind: MicroKind },
): Promise<string> {
  const id = newId()
  await db.sessions.add({
    id,
    dayTemplateId: day.id,
    name: day.name,
    slots: structuredClone(cycle?.slots ?? day.slots),
    ...(cycle && { mesoId: cycle.mesoId, microIndex: cycle.microIndex, microKind: cycle.microKind }),
    startedAt: now(),
    notes: '',
    exerciseNotes: {},
    extraSets: {},
    warmupSets: {},
    updatedAt: now(),
    deleted: false,
  })
  return id
}

export async function deleteSession(id: string) {
  await db.transaction('rw', db.sessions, db.setEntries, async () => {
    await db.sessions.update(id, { deleted: true, updatedAt: now() })
    await db.setEntries.where('sessionId').equals(id).modify({ deleted: true, updatedAt: now() })
  })
}
