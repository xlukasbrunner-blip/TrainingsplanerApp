import { MUSCLES, type MuscleFactors } from '../db/types'
import { NumberField } from './ui'

/** Ein Faktor 0–1 pro Muskelgruppe; leer bedeutet 0. */
export function FactorEditor({ value, onChange }: { value: MuscleFactors; onChange: (v: MuscleFactors) => void }) {
  return (
    <div className="grid grid-cols-2 gap-x-4 gap-y-2">
      {MUSCLES.map((m) => (
        <label key={m} className="flex items-center justify-between gap-2 text-sm">
          <span className={value[m] ? 'font-medium' : 'text-muted'}>{m}</span>
          <NumberField
            className="max-w-16 px-2 text-center"
            label={`Faktor ${m}`}
            max={1}
            value={value[m]}
            onChange={(n) => {
              const next = { ...value }
              if (n === undefined) delete next[m]
              else next[m] = n
              onChange(next)
            }}
          />
        </label>
      ))}
    </div>
  )
}
