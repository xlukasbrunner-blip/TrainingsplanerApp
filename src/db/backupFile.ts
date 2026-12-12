import { createBackup, type Backup } from '../logic/backup'
import { db, now } from './db'

const tables = [db.exercises, db.dayTemplates, db.sessions, db.setEntries, db.settings, db.macrocycles, db.mesocycles]

export async function downloadBackup() {
  const backup = await db.transaction('r', tables, async () =>
    createBackup({
      exercises: await db.exercises.toArray(),
      dayTemplates: await db.dayTemplates.toArray(),
      sessions: await db.sessions.toArray(),
      setEntries: await db.setEntries.toArray(),
      settings: await db.settings.toArray(),
      macrocycles: await db.macrocycles.toArray(),
      mesocycles: await db.mesocycles.toArray(),
    }, now()),
  )
  const url = URL.createObjectURL(new Blob([JSON.stringify(backup, null, 1)], { type: 'application/json' }))
  const link = document.createElement('a')
  link.href = url
  link.download = `trainingsplaner-${backup.exportedAt.slice(0, 16).replace(/[T:]/g, '-')}.json`
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}

/** Ersetzt alles in einem Rutsch. Geht etwas schief, bleibt der alte Stand vollständig erhalten. */
export async function restoreBackup({ data }: Backup) {
  await db.transaction('rw', tables, async () => {
    for (const table of tables) await table.clear()
    await db.exercises.bulkAdd(data.exercises)
    await db.dayTemplates.bulkAdd(data.dayTemplates)
    await db.sessions.bulkAdd(data.sessions)
    await db.setEntries.bulkAdd(data.setEntries)
    await db.settings.bulkAdd(data.settings)
    await db.macrocycles.bulkAdd(data.macrocycles)
    await db.mesocycles.bulkAdd(data.mesocycles)
  })
}
