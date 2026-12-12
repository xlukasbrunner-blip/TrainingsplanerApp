import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useExerciseMap } from '../components/hooks'
import { Header } from '../components/ui'
import { missingFrom } from '../db/exerciseCatalog'
import { MEASURE_TYPES } from '../db/types'

export default function Exercises() {
  const [search, setSearch] = useState('')
  const map = useExerciseMap()
  if (!map) return null
  const all = [...map.values()].filter((e) => !e.deleted).sort((a, b) => a.name.localeCompare(b.name, 'de'))
  const missing = missingFrom(all).length
  const query = search.trim().toLowerCase()
  const shown = all.filter((e) => `${e.name} ${e.pattern}`.toLowerCase().includes(query))

  return (
    <>
      <Header title="Übungen">
        <Link to="/uebungen/neu" className="btn btn-main">+ Neu</Link>
      </Header>
      {all.length === 0 ? (
        <p className="text-muted">Noch keine Übungen. Übernimm sie aus der Übungsliste oder lege mit „+ Neu“ eigene an.</p>
      ) : (
        <input className="field mb-4" type="search" placeholder="Suchen (Name oder Muster)" aria-label="Übung suchen" value={search} onChange={(e) => setSearch(e.target.value)} />
      )}
      {missing > 0 && !query && (
        <Link to="/uebungen/liste" className={`btn mb-4 mt-4 w-full ${all.length ? '' : 'btn-main'}`}>Aus Übungsliste übernehmen ({missing})</Link>
      )}
      <ul className="space-y-2">
        {shown.map((e) => (
          <li key={e.id}>
            <Link to={`/uebungen/${e.id}`} className="card block py-3">
              <span className="font-medium">{e.name}</span>
              <span className="block text-sm text-muted">
                {MEASURE_TYPES[e.measureType]} · {e.pattern}{e.unilateral && ' · einseitig'}
              </span>
            </Link>
          </li>
        ))}
      </ul>
      {all.length > 0 && shown.length === 0 && <p className="text-muted">Nichts gefunden.</p>}
    </>
  )
}
