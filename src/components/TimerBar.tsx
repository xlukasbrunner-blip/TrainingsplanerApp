import { formatClock } from '../logic/sets'
import { timer, useTimer } from './timerStore'

/** Schwebende Leiste am unteren Rand, mit dem Daumen erreichbar. */
export function TimerBar({ inSession }: { inSession: boolean }) {
  const t = useTimer()
  if (!t) {
    if (!inSession) return null
    return (
      <div className="border-t border-line p-3">
        <button className="btn btn-main mx-auto flex h-14 w-full max-w-2xl text-lg" onClick={() => timer.start(120, 'von Hand gestartet')}>
          Pause starten (2:00)
        </button>
      </div>
    )
  }
  const over = t.remaining <= 0
  const progress = Math.min(1, Math.max(0, t.remaining / t.durationSec))
  return (
    <div className="border-t border-line" role="timer" aria-label="Pausentimer">
      <div className="h-1 bg-accent" style={{ width: `${progress * 100}%` }} />
      <div className="mx-auto max-w-2xl p-3">
        <div className="mb-2 flex items-baseline justify-between gap-3">
          <span className="min-w-0 truncate text-sm text-muted">{over ? 'Pause vorbei' : 'Pause'} · {t.label}</span>
          <span className={`text-3xl font-semibold tabular-nums ${over ? 'text-accent' : ''}`}>
            {over ? `+${formatClock(-t.remaining)}` : formatClock(t.remaining)}
          </span>
        </div>
        <div className="flex gap-2">
          <button className="btn h-14 px-3" onClick={() => timer.adjust(-15)} disabled={over}>−15 s</button>
          <button className="btn btn-main h-14 flex-1 text-lg" onClick={timer.stop}>{over ? 'Weiter' : 'Stopp'}</button>
          <button className="btn h-14 px-3" onClick={() => timer.adjust(15)}>+15 s</button>
        </div>
      </div>
    </div>
  )
}
