import { useEffect } from 'react'
import { Navigate, NavLink, Route, Routes, useLocation } from 'react-router-dom'
import { useRegisterSW } from 'virtual:pwa-register/react'
import { useActiveSession } from './components/hooks'
import { TimerBar } from './components/TimerBar'
import { useWakeLock } from './components/timerStore'
import DayEdit from './pages/DayEdit'
import Days from './pages/Days'
import ExerciseCatalog from './pages/ExerciseCatalog'
import ExerciseEdit from './pages/ExerciseEdit'
import Exercises from './pages/Exercises'
import Home from './pages/Home'
import MesoEdit from './pages/MesoEdit'
import Plan from './pages/Plan'
import SessionPage from './pages/Session'
import SettingsPage from './pages/Settings'
import Summary from './pages/Summary'

const NAV = [['/', 'Training'], ['/plan', 'Plan'], ['/uebungen', 'Übungen'], ['/einstellungen', 'Einstellungen']]

export default function App() {
  const { pathname } = useLocation()
  const active = useActiveSession()
  const { needRefresh: [needRefresh], updateServiceWorker } = useRegisterSW()
  useWakeLock(!!active)
  useEffect(() => {
    // Klammern nötig: Neuere Chrome-Versionen geben hier ein Promise zurück, das React nicht verträgt.
    window.scrollTo(0, 0)
  }, [pathname])
  const inSession = /^\/training\/[^/]+$/.test(pathname)

  return (
    <div className="flex min-h-dvh flex-col">
      <main className="mx-auto w-full max-w-2xl flex-1 px-4 pb-8">
        {needRefresh && !active && (
          <div className="card mt-4 flex items-center justify-between gap-3">
            <span>Es gibt eine neue Version.</span>
            <button className="btn btn-main" onClick={() => updateServiceWorker(true)}>Neue Version laden</button>
          </div>
        )}
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/training/:id" element={<SessionPage />} />
          <Route path="/training/:id/fertig" element={<Summary />} />
          <Route path="/uebungen" element={<Exercises />} />
          <Route path="/uebungen/neu" element={<ExerciseEdit key="neu" />} />
          <Route path="/uebungen/liste" element={<ExerciseCatalog />} />
          <Route path="/uebungen/:id" element={<ExerciseEdit />} />
          <Route path="/plan" element={<Plan />} />
          <Route path="/plan/:id" element={<MesoEdit />} />
          <Route path="/tage" element={<Days />} />
          <Route path="/tage/:id" element={<DayEdit />} />
          <Route path="/einstellungen" element={<SettingsPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </main>
      <div className="sticky bottom-0 z-20 bg-card pb-[env(safe-area-inset-bottom)]">
        <TimerBar inSession={inSession && !!active} />
        {!inSession && (
          <nav className="border-t border-line">
            <div className="mx-auto flex max-w-2xl">
              {NAV.map(([to, label]) => (
                <NavLink key={to} to={to} end={to === '/'}
                  className={({ isActive }) => `flex min-h-14 flex-1 items-center justify-center text-sm ${isActive ? 'font-semibold text-accent' : 'text-muted'}`}>
                  {label}
                </NavLink>
              ))}
            </div>
          </nav>
        )}
      </div>
    </div>
  )
}
