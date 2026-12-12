import { useLiveQuery } from 'dexie-react-hooks'
import { Link, useNavigate } from 'react-router-dom'
import { useActiveSession, useDays } from '../components/hooks'
import { Header } from '../components/ui'
import { db, startSession } from '../db/db'
import { formatDate } from '../logic/sets'

export default function Home() {
  const navigate = useNavigate()
  const days = useDays()
  const active = useActiveSession()
  const past = useLiveQuery(() => db.sessions.orderBy('startedAt').reverse().filter((s) => !s.deleted && !!s.endedAt).toArray())
  if (!days || active === undefined || !past) return null

  return (
    <>
      <Header title="Training" />
      {active ? (
        <Link to={`/training/${active.id}`} className="card block border-accent">
          <span className="text-sm text-muted">Läuft gerade</span>
          <span className="mb-3 block text-lg font-semibold">{active.name}</span>
          <span className="btn btn-main w-full">Weiter trainieren</span>
        </Link>
      ) : days.length === 0 ? (
        <div className="card space-y-3">
          <p>Willkommen! Lege zuerst einen Trainingstag an oder lade den Beispieltag.</p>
          <Link to="/tage" className="btn btn-main w-full">Zu den Tagen</Link>
        </div>
      ) : (
        <ul className="space-y-2">
          {days.map((d) => {
            const last = past.find((s) => s.dayTemplateId === d.id)
            return (
              <li key={d.id} className="card flex items-center gap-3 py-3">
                <div className="min-w-0 flex-1">
                  <p className="font-medium">{d.name}</p>
                  <p className="text-sm text-muted">{last ? `Zuletzt ${formatDate(last.startedAt)}` : 'Noch nie trainiert'}</p>
                </div>
                <button className="btn btn-main" disabled={d.slots.length === 0} aria-label={`${d.name} starten`}
                  onClick={async () => navigate(`/training/${await startSession(d)}`)}>Starten</button>
              </li>
            )
          })}
        </ul>
      )}
      {past.length > 0 && (
        <section className="mt-8">
          <h2 className="mb-2 font-semibold">Vergangene Trainings</h2>
          <ul className="space-y-2">
            {past.map((s) => (
              <li key={s.id}>
                <Link to={`/training/${s.id}/fertig`} className="card block py-3">
                  <span className="block font-medium">{s.name}</span>
                  <span className="text-sm text-muted">{formatDate(s.startedAt)}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  )
}
