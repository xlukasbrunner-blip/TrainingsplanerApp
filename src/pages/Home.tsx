import { useLiveQuery } from 'dexie-react-hooks'
import { Link, useNavigate } from 'react-router-dom'
import { useActiveSession, useDays, useMesoDays, useMesos } from '../components/hooks'
import { Header } from '../components/ui'
import { activateMeso, finishMeso, skipDay, startMesoDay, undoSkip } from '../db/cycles'
import { db, startSession } from '../db/db'
import type { DayTemplate, Mesocycle, Session } from '../db/types'
import { progressOf } from '../logic/cycle'
import { formatDate } from '../logic/sets'

export default function Home() {
  const navigate = useNavigate()
  const days = useDays()
  const mesos = useMesos()
  const active = useActiveSession()
  const past = useLiveQuery(() => db.sessions.orderBy('startedAt').reverse().filter((s) => !s.deleted && !!s.endedAt).toArray())
  if (!days || !mesos || active === undefined || !past) return null
  const meso = mesos.find((m) => m.status === 'active')

  const freeDays = (
    <ul className="space-y-2">
      {days.map((d) => {
        const last = past.find((s) => s.dayTemplateId === d.id)
        return (
          <li key={d.id} className="card flex items-center gap-3 py-3">
            <div className="min-w-0 flex-1">
              <p className="font-medium">{d.name}</p>
              <p className="text-sm text-muted">{last ? `Zuletzt ${formatDate(last.startedAt)}` : 'Noch nie trainiert'}</p>
            </div>
            <button className={`btn ${meso ? '' : 'btn-main'}`} disabled={d.slots.length === 0} aria-label={`${d.name} starten`}
              onClick={async () => navigate(`/training/${await startSession(d)}`)}>Starten</button>
          </li>
        )
      })}
    </ul>
  )

  return (
    <>
      <Header title="Training" />
      {active ? (
        <Link to={`/training/${active.id}`} className="card block border-accent">
          <span className="text-sm text-muted">Läuft gerade</span>
          <span className="mb-3 block text-lg font-semibold">{active.name}</span>
          <span className="btn btn-main w-full">Weiter trainieren</span>
        </Link>
      ) : meso ? (
        <>
          <ActiveMeso meso={meso} mesos={mesos} past={past} />
          {days.length > 0 && (
            <details className="mt-6">
              <summary className="py-2 text-muted">Ohne Plan trainieren</summary>
              {freeDays}
            </details>
          )}
        </>
      ) : days.length === 0 ? (
        <div className="card space-y-3">
          <p>Willkommen! Lege zuerst einen Trainingstag an oder lade den Beispieltag.</p>
          <Link to="/tage" className="btn btn-main w-full">Zu den Tagesvorlagen</Link>
        </div>
      ) : (
        <>
          {freeDays}
          <Link to="/plan" className="btn mt-4 w-full">Aus deinen Tagen einen Block planen</Link>
        </>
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

function ActiveMeso({ meso, mesos, past }: { meso: Mesocycle; mesos: Mesocycle[]; past: Session[] }) {
  const navigate = useNavigate()
  const days = useMesoDays(meso.id)
  if (!days) return null
  const { micro, openDays, doneDays } = progressOf(meso, days, past)
  const start = async (day: DayTemplate) => navigate(`/training/${await startMesoDay(meso, days, day, micro!)}`)
  const skip = (day: DayTemplate) => {
    if (confirm(`„${day.name}“ in diesem Mikrozyklus überspringen?`)) void skipDay(meso, micro!, day.id)
  }

  // Rückgängig nur, solange nach dem Überspringen kein späterer Mikrozyklus trainiert wurde
  const [skippedIndex, skippedId] = meso.skippedDays.at(-1)?.split('|') ?? []
  const skipped = days.find((d) => d.id === skippedId)
  const trained = Math.max(-1, ...past.filter((s) => s.mesoId === meso.id).map((s) => s.microIndex ?? -1))
  const undo = skipped && Number(skippedIndex) >= trained && (
    <p className="mt-3 flex items-center justify-between gap-2 text-sm text-muted">
      Übersprungen: {skipped.name}
      <button className="btn px-3" onClick={() => undoSkip(meso)}>Rückgängig</button>
    </p>
  )

  if (!micro) {
    const next = mesos.find((m) => meso.macroId && m.macroId === meso.macroId && m.order > meso.order && m.status === 'planned')
    return (
      <div className="card space-y-3 border-accent">
        <p className="text-lg font-semibold">{meso.name} ist geschafft!</p>
        {next && <p className="text-muted">Als Nächstes kommt „{next.name}“.</p>}
        <button className="btn btn-main w-full" onClick={async () => {
          await finishMeso(meso.id)
          if (!next) return navigate('/plan')
          // Ohne Tage kann der nächste Block noch nicht starten
          if (await db.dayTemplates.filter((d) => d.mesoId === next.id && !d.deleted && d.slots.length > 0).count()) await activateMeso(next.id)
          else navigate(`/plan/${next.id}`)
        }}>{next ? 'Abschließen und weiter' : 'Block abschließen'}</button>
        {undo}
      </div>
    )
  }
  const [first, ...others] = openDays
  return (
    <div className="card border-accent">
      <Link to={`/plan/${meso.id}`} className="block text-sm text-muted underline">{meso.name}</Link>
      <p className="text-sm text-muted">{micro.label} · {doneDays} von {days.length} Tagen erledigt</p>
      {first ? (
        <>
          <p className="mt-3 mb-3 text-lg font-semibold">{first.name}</p>
          <button className="btn btn-main w-full" disabled={first.slots.length === 0} onClick={() => start(first)}>Training starten</button>
          <button className="btn mt-2 w-full" onClick={() => skip(first)}>Überspringen</button>
        </>
      ) : <p className="mt-3">Dieser Block hat noch keine Tage.</p>}
      {others.length > 0 && (
        <details className="mt-3">
          <summary className="py-2 text-sm text-muted">Anderen Tag wählen</summary>
          <ul className="space-y-2">
            {others.map((d) => (
              <li key={d.id} className="flex items-center gap-2">
                <span className="min-w-0 flex-1">{d.name}</span>
                <button className="btn px-3" aria-label={`${d.name} überspringen`} onClick={() => skip(d)}>Auslassen</button>
                <button className="btn px-3" aria-label={`${d.name} starten`} disabled={d.slots.length === 0} onClick={() => start(d)}>Starten</button>
              </li>
            ))}
          </ul>
        </details>
      )}
      {undo}
    </div>
  )
}
