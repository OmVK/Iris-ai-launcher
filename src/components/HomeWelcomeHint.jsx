import { useState } from 'react'

const HINT_KEY = 'iris_home_hint_done'

const STEPS = [
  { icon: 'swipe_up', text: 'Swipe up to see all your apps' },
  { icon: 'touch_app', text: 'Hold an app and choose Add to Home' },
  { icon: 'search', text: 'Double-tap here to search' },
]

export default function HomeWelcomeHint() {
  const [done, setDone] = useState(() => localStorage.getItem(HINT_KEY) === 'true')
  if (done) return null

  const dismiss = () => {
    localStorage.setItem(HINT_KEY, 'true')
    setDone(true)
  }

  return (
    <div className="w-[min(20rem,calc(100%-32px))] mx-auto my-auto iris-card border border-primary-fixed-dim/20 rounded-2xl p-4 space-y-3 font-mono-data">
      <p className="text-xs font-bold uppercase tracking-wider text-primary-fixed-dim">Your Home is empty</p>
      {STEPS.map(step => (
        <div key={step.icon} className="flex items-center gap-3 text-[11px] text-on-surface-variant">
          <span className="material-symbols-outlined text-lg text-primary-fixed-dim">{step.icon}</span>
          <span>{step.text}</span>
        </div>
      ))}
      <button type="button" onClick={dismiss} className="w-full py-2 rounded-lg bg-primary-fixed-dim/15 border border-primary-fixed-dim/40 text-primary-fixed-dim text-[11px] font-bold uppercase active:scale-95 transition-transform">
        Got it
      </button>
    </div>
  )
}
