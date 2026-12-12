import { useLiveQuery } from 'dexie-react-hooks'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useExerciseMap, useSettings } from '../components/hooks'
import { Header } from '../components/ui'
import { db, deleteSession, getSettings } from '../db/db'
import { currentE1rm } from '../logic/e1rm'
import { pastUnits } from '../logic/progression'
import { countWorkSets, formatDate, formatNumber, formatSets, volumePerMuscle } from '../logic/sets'

const kg = (n: number) => formatNumber(Math.round(n * 10) / 10)
const percent = (x: number) => Math.abs(x) < 0.0005 ? 'unverändert' : `${x >= 0 ? '+' : '−'}${formatNumber(Math.abs(Math.round(x * 1000) / 10))} %`

export default function Summary() {
  const { id } = useParams()
  const navigate = useNavigate()
  const exercises = useExerciseMap()
  const settings = useSettings()
  const session = useLiveQuery(async () => (await db.sessions.get(id!)) ?? null, [id])
  const entries = useLiveQuery(() => db.setEntries.where('sessionId').equals(id!).filter((e) => !e.deleted).toArray(), [id])
  const e1rms = useLiveQuery(async () => {
    const current = await db.sessions.get(id!)
    // Deload ist absichtlich leicht und verändert das e1RM nicht
    if (!current || current.microKind === 'deload') return []
    const { bodyweightKg, maxE1rmChangePct } = await getSettings()
    const result: { slotId: string; before?: number; after: number }[] = []
    for (const slot of current.slots) {
      const exercise = await db.exercises.get(slot.exerciseId)
      if (!exercise) continue
      const all = await db.setEntries.where('exerciseId').equals(slot.exerciseId).toArray()
      const sessions = (await db.sessions.bulkGet([...new Set(all.map((e) => e.sessionId))])).filter((s) => !!s)
      const past = pastUnits(all, new Map(sessions.map((s) => [s.id, s])), slot, current.id, current.startedAt).map((u) => u.entries)
      const today = all.filter((e) => e.sessionId === current.id && e.slotId === slot.id && !e.isWarmup && !e.deleted)
      const before = currentE1rm(past, exercise, bodyweightKg, maxE1rmChangePct / 100)
      const after = currentE1rm([...past, today], exercise, bodyweightKg, maxE1rmChangePct / 100)
      if (after !== undefined && currentE1rm([today], exercise, bodyweightKg) !== undefined) result.push({ slotId: slot.id, before, after })
    }
    return result
  }, [id])
  if (session === null || session?.deleted) return <Header title="Training nicht gefunden" back="/" />
  if (!session || !entries || !exercises || !e1rms) return null

  const volume = volumePerMuscle(entries, (exId) => exercises.get(exId)?.muscleFactors)
  const most = volume[0]?.[1] ?? 1
  const minutes = session.endedAt ? Math.round((Date.parse(session.endedAt) - Date.parse(session.startedAt)) / 60_000) : undefined

  async function remove() {
    if (!confirm('Dieses Training mit allen Sätzen löschen?')) return
    await deleteSession(session!.id)
    navigate('/')
  }

  return (
    <>
      <Header title={session.name} back="/">
        <Link className="btn" to={`/training/${session.id}`}>Ändern</Link>
      </Header>
      <p className="mb-4 text-muted">
        {formatDate(session.startedAt)}{minutes !== undefined && ` · ${minutes} min`} · {countWorkSets(entries)} Arbeitssätze
      </p>
      {volume.length > 0 && (
        <section className="card mb-4">
          <h2 className="mb-3 font-semibold">Sätze pro Muskel</h2>
          <ul className="space-y-2 text-sm">
            {volume.map(([muscle, sets]) => (
              <li key={muscle} className="grid grid-cols-[9rem_1fr_2.5rem] items-center gap-2">
                <span>{muscle}</span>
                <span className="h-2 rounded-full bg-accent" style={{ width: `${(sets / most) * 100}%` }} />
                <span className="text-right tabular-nums">{formatNumber(sets)}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
      <section className="card space-y-3">
        {session.slots.map((slot) => {
          const ex = exercises.get(slot.exerciseId)
          if (!ex) return null
          const text = (isWarmup: boolean) =>
            formatSets(entries.filter((e) => e.slotId === slot.id && e.isWarmup === isWarmup), ex.measureType, settings.atMeans)
          const e1rm = e1rms.find((e) => e.slotId === slot.id)
          return (
            <div key={slot.id}>
              <p className="font-medium"><span className="text-accent">{slot.group}{slot.groupOrder}</span> {ex.name}</p>
              <p className="text-sm">{text(false) || '–'}</p>
              {e1rm && (
                <p className="text-sm text-muted">
                  e1RM {e1rm.before !== undefined && `${kg(e1rm.before)} → `}{kg(e1rm.after)} kg
                  {e1rm.before !== undefined && ` (${percent(e1rm.after / e1rm.before - 1)})`}
                </p>
              )}
              {text(true) && <p className="text-sm text-muted">Aufwärmen: {text(true)}</p>}
              {session.exerciseNotes[slot.id] && <p className="text-sm whitespace-pre-line text-muted">{session.exerciseNotes[slot.id]}</p>}
            </div>
          )
        })}
        {session.notes && <p className="border-t border-line pt-3 whitespace-pre-line">{session.notes}</p>}
      </section>
      <button className="btn btn-danger mt-6 w-full" onClick={remove}>Training löschen</button>
    </>
  )
}
