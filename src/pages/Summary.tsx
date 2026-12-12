import { useLiveQuery } from 'dexie-react-hooks'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useExerciseMap, useSettings } from '../components/hooks'
import { Header } from '../components/ui'
import { db, deleteSession } from '../db/db'
import { countWorkSets, formatDate, formatNumber, formatSets, volumePerMuscle } from '../logic/sets'

export default function Summary() {
  const { id } = useParams()
  const navigate = useNavigate()
  const exercises = useExerciseMap()
  const settings = useSettings()
  const session = useLiveQuery(async () => (await db.sessions.get(id!)) ?? null, [id])
  const entries = useLiveQuery(() => db.setEntries.where('sessionId').equals(id!).filter((e) => !e.deleted).toArray(), [id])
  if (session === null || session?.deleted) return <Header title="Training nicht gefunden" back="/" />
  if (!session || !entries || !exercises) return null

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
          return (
            <div key={slot.id}>
              <p className="font-medium"><span className="text-accent">{slot.group}{slot.groupOrder}</span> {ex.name}</p>
              <p className="text-sm">{text(false) || '–'}</p>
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
