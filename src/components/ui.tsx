import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'

const parse = (text: string) => {
  const n = Number(text.trim().replace(',', '.'))
  return text.trim() === '' || !Number.isFinite(n) || n < 0 ? undefined : n
}
const format = (n?: number) => (n === undefined ? '' : String(n).replace('.', ','))

/** Zahlenfeld mit Zifferntastatur; versteht Komma und Punkt. Leer = undefined. */
export function NumberField(props: {
  value?: number
  onChange: (value?: number) => void
  label: string
  className?: string
  invalid?: boolean
  max?: number
}) {
  const { value, onChange, label, className = '', invalid, max } = props
  const [text, setText] = useState(format(value))
  const input = useRef<HTMLInputElement>(null)
  useEffect(() => {
    // Während des Tippens nicht dazwischenfunken
    if (document.activeElement !== input.current) setText(format(value))
  }, [value])
  return (
    <input
      ref={input}
      className={`field ${invalid ? 'border-danger' : ''} ${className}`}
      inputMode="decimal"
      autoComplete="off"
      aria-label={label}
      aria-invalid={invalid}
      value={text}
      onFocus={(e) => e.target.select()}
      onChange={(e) => {
        const n = parse(e.target.value)
        if (n !== undefined && max !== undefined && n > max) return
        setText(e.target.value)
        onChange(n)
      }}
      onBlur={() => setText(format(value))}
    />
  )
}

/** Textfeld, das sofort speichert, ohne dass beim Tippen der Cursor springt. */
export function NoteField(props: { value: string; onChange: (v: string) => void; label: string; rows?: number }) {
  const [text, setText] = useState(props.value)
  return (
    <textarea
      className="field"
      rows={props.rows ?? 2}
      aria-label={props.label}
      placeholder={props.label}
      value={text}
      onChange={(e) => {
        setText(e.target.value)
        props.onChange(e.target.value)
      }}
    />
  )
}

export function Labeled({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="block min-w-0">
      <span className="mb-1 block text-sm text-muted">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-xs text-muted">{hint}</span>}
    </label>
  )
}

export function Toggle(props: { label: string; checked: boolean; onChange: (v: boolean) => void; hint?: string; disabled?: boolean }) {
  return (
    <label className="flex min-h-11 cursor-pointer items-center justify-between gap-4">
      <span>
        {props.label}
        {props.hint && <span className="block text-xs text-muted">{props.hint}</span>}
      </span>
      <input type="checkbox" className="size-6 shrink-0 accent-accent" checked={props.checked} disabled={props.disabled} onChange={(e) => props.onChange(e.target.checked)} />
    </label>
  )
}

export function Select<T extends string>(props: { label: string; value: T; options: Record<T, string>; onChange: (v: T) => void }) {
  return (
    <select className="field" aria-label={props.label} value={props.value} onChange={(e) => props.onChange(e.target.value as T)}>
      {(Object.entries(props.options) as [T, string][]).map(([key, text]) => (
        <option key={key} value={key}>{text}</option>
      ))}
    </select>
  )
}

export function Header({ title, back, children }: { title: string; back?: string; children?: ReactNode }) {
  const navigate = useNavigate()
  return (
    <header className="sticky top-0 z-10 -mx-4 mb-4 flex min-h-14 items-center gap-2 border-b border-line bg-bg px-4 py-2">
      {back && (
        <button className="-ml-2 size-11 text-2xl" aria-label="Zurück" onClick={() => navigate(back)}>‹</button>
      )}
      <h1 className="min-w-0 flex-1 truncate text-xl font-semibold">{title}</h1>
      {children}
    </header>
  )
}
