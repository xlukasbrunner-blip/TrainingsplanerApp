import { Link, useNavigate } from 'react-router-dom'
import { useDays } from '../components/hooks'
import { Header } from '../components/ui'
import { db, newId, now } from '../db/db'
import { loadSampleDay } from '../db/sampleDay'

export default function Days() {
  const navigate = useNavigate()
  const days = useDays()
  if (!days) return null

  async function create() {
    const id = newId()
    await db.dayTemplates.add({ id, name: 'Neuer Tag', order: await db.dayTemplates.count(), slots: [], updatedAt: now(), deleted: false })
    navigate(`/tage/${id}`)
  }

  async function move(i: number, direction: -1 | 1) {
    const order = [...days!]
    ;[order[i], order[i + direction]] = [order[i + direction], order[i]]
    await db.transaction('rw', db.dayTemplates, async () => {
      for (const [k, d] of order.entries()) {
        if (d.order !== k) await db.dayTemplates.update(d.id, { order: k, updatedAt: now() })
      }
    })
  }

  return (
    <>
      <Header title="Tage">
        <button className="btn btn-main" onClick={create}>+ Neu</button>
      </Header>
      {days.length === 0 && <p className="mb-4 text-muted">Ein Tag ist eine Vorlage für ein Training, z. B. „Pull 1“.</p>}
      <ul className="space-y-2">
        {days.map((d, i) => (
          <li key={d.id} className="card flex items-center gap-1 p-2">
            <Link to={`/tage/${d.id}`} className="min-w-0 flex-1 px-2 py-1">
              <span className="block font-medium">{d.name}</span>
              <span className="text-sm text-muted">{d.slots.length} {d.slots.length === 1 ? 'Übung' : 'Übungen'}</span>
            </Link>
            <button className="size-11 disabled:opacity-25" aria-label={`${d.name} nach oben`} disabled={i === 0} onClick={() => move(i, -1)}>↑</button>
            <button className="size-11 disabled:opacity-25" aria-label={`${d.name} nach unten`} disabled={i === days.length - 1} onClick={() => move(i, 1)}>↓</button>
          </li>
        ))}
      </ul>
      <button className="btn mt-6 w-full" onClick={async () => navigate(`/tage/${await loadSampleDay()}`)}>Beispieltag B2 laden</button>
    </>
  )
}
