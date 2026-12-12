import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useMacros, useMesos } from '../components/hooks'
import { Header, Labeled, Select } from '../components/ui'
import { createMacro, createMeso, deleteMacro } from '../db/cycles'
import { db, now } from '../db/db'
import { GOALS, type Goal, type Mesocycle } from '../db/types'
import { microsOf } from '../logic/cycle'

const STATUS = { planned: 'Geplant', active: 'Läuft', done: 'Fertig' }

export default function Plan() {
  const navigate = useNavigate()
  const mesos = useMesos()
  const macros = useMacros()
  if (!mesos || !macros) return null
  const single = mesos.filter((m) => !macros.some((x) => x.id === m.macroId))

  return (
    <>
      <Header title="Plan">
        <button className="btn btn-main" onClick={async () => navigate(`/plan/${await createMeso('muscle')}`)}>+ Block</button>
      </Header>

      <Link to="/tage" className="card mb-6 flex items-center justify-between gap-3 py-3">
        <span>
          <span className="block font-medium">Tagesvorlagen</span>
          <span className="text-sm text-muted">Deine Tage, z. B. „Pull 1“, zum Übernehmen in einen Block</span>
        </span>
        <span aria-hidden className="text-2xl text-muted">›</span>
      </Link>

      {mesos.length === 0 && (
        <p className="mb-4 text-muted">
          Ein Block (Mesozyklus) besteht aus Intro, Aufbau und Deload. Du legst die Tage einmal fest, die App plant daraus alle Mikrozyklen.
        </p>
      )}
      <MesoList mesos={single} />

      {macros.map((macro) => (
        <section key={macro.id} className="mt-6">
          <div className="mb-2 flex items-center gap-2">
            <input className="field font-semibold" aria-label="Name des Makrozyklus" defaultValue={macro.name}
              onChange={(e) => db.macrocycles.update(macro.id, { name: e.target.value, updatedAt: now() })} />
            <button className="btn btn-danger px-3" onClick={() => {
              if (confirm(`Makrozyklus „${macro.name}“ auflösen? Die Blöcke bleiben erhalten.`)) void deleteMacro(macro.id)
            }}>Auflösen</button>
          </div>
          <MesoList mesos={mesos.filter((m) => m.macroId === macro.id)} />
          <button className="btn mt-2 w-full" onClick={async () => navigate(`/plan/${await createMeso('muscle', macro.id)}`)}>+ Block in diesen Makrozyklus</button>
        </section>
      ))}

      <MacroForm />
    </>
  )
}

function MesoList({ mesos }: { mesos: Mesocycle[] }) {
  async function move(i: number, direction: -1 | 1) {
    const [a, b] = [mesos[i], mesos[i + direction]]
    await db.transaction('rw', db.mesocycles, async () => {
      await db.mesocycles.update(a.id, { order: b.order, updatedAt: now() })
      await db.mesocycles.update(b.id, { order: a.order, updatedAt: now() })
    })
  }
  return (
    <ol className="space-y-2">
      {mesos.map((m, i) => (
        <li key={m.id} className={`card flex items-center gap-1 p-2 ${m.status === 'active' ? 'border-accent' : ''}`}>
          <Link to={`/plan/${m.id}`} className="min-w-0 flex-1 px-2 py-1">
            <span className="block font-medium">{m.name}</span>
            <span className="text-sm text-muted">{STATUS[m.status]} · {GOALS[m.goal]} · {microsOf(m).length} Mikrozyklen</span>
          </Link>
          <button className="size-11 disabled:opacity-25" aria-label={`${m.name} nach oben`} disabled={i === 0} onClick={() => move(i, -1)}>↑</button>
          <button className="size-11 disabled:opacity-25" aria-label={`${m.name} nach unten`} disabled={i === mesos.length - 1} onClick={() => move(i, 1)}>↓</button>
        </li>
      ))}
    </ol>
  )
}

function MacroForm() {
  const [name, setName] = useState('')
  const [goals, setGoals] = useState<Goal[]>(['muscle', 'strength', 'neural'])
  return (
    <details className="card mt-6">
      <summary className="font-semibold">Makrozyklus anlegen</summary>
      <form className="mt-3 space-y-4" onSubmit={async (e) => {
        e.preventDefault()
        await createMacro(name.trim() || 'Makrozyklus', goals)
        setName('')
      }}>
        <p className="text-sm text-muted">Ein Makrozyklus reiht mehrere Blöcke aneinander. Für jeden Schwerpunkt wird ein Block angelegt.</p>
        <Labeled label="Name"><input className="field" placeholder="z. B. Winter" value={name} onChange={(e) => setName(e.target.value)} /></Labeled>
        {goals.map((goal, i) => (
          <div key={i} className="flex items-center gap-2">
            <span className="w-6 text-muted">{i + 1}.</span>
            <Select label={`Schwerpunkt ${i + 1}`} value={goal} options={GOALS} onChange={(g) => setGoals(goals.map((x, k) => (k === i ? g : x)))} />
            <button type="button" className="size-11 shrink-0 disabled:opacity-25" aria-label={`Schwerpunkt ${i + 1} entfernen`}
              disabled={goals.length === 1} onClick={() => setGoals(goals.filter((_, k) => k !== i))}>✕</button>
          </div>
        ))}
        <button type="button" className="btn w-full" onClick={() => setGoals([...goals, 'muscle'])}>+ Schwerpunkt</button>
        <button className="btn btn-main w-full">Anlegen</button>
      </form>
    </details>
  )
}
