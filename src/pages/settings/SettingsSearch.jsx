import { SECTIONS } from '../../utils/settingsIndex'

export function SettingsSearchBox({ value, onChange }) {
  return (
    <div className="glass-chip glass-border rounded-xl pl-3.5 pr-1 flex items-center gap-2.5 border border-white/10 focus-within:border-primary-fixed-dim/50">
      <span className="material-symbols-outlined text-primary-fixed-dim text-sm">search</span>
      <input
        type="text"
        value={value}
        onChange={e => onChange(e.target.value)}
        aria-label="Search settings"
        placeholder="Search settings, like font or update"
        className="bg-transparent border-none focus:outline-none w-full min-h-[44px] text-[11px] font-mono-data text-white placeholder:text-white/35"
      />
      {value && (
        <button type="button" aria-label="Clear search" onClick={() => onChange('')} className="material-symbols-outlined w-11 h-11 shrink-0 text-white/50 hover:text-white text-sm">close</button>
      )}
    </div>
  )
}

export function SettingsSearchResults({ results, onOpen }) {
  if (results.length === 0) {
    return <p role="status" className="py-8 text-center font-mono-data text-[11px] text-on-surface-variant/60">No setting found. Try another word.</p>
  }
  return (
    <ul aria-label="Matching settings" className="iris-card border border-outline-variant/30 glass-border rounded-xl font-mono-data divide-y divide-white/5 overflow-hidden">
      {results.map(setting => (
        <li key={setting.id}>
          <button type="button" onClick={() => onOpen(setting)} className="w-full min-h-[56px] px-4 py-2 flex items-center gap-3 text-left active:bg-white/10">
            <span className="material-symbols-outlined text-primary-fixed-dim text-base shrink-0">{SECTIONS[setting.section].icon}</span>
            <span className="min-w-0 flex-1">
              <span className="block text-xs text-white">{setting.label}</span>
              <span className="block text-[10.5px] text-on-surface-variant/50">{SECTIONS[setting.section].title}</span>
            </span>
            <span className="material-symbols-outlined text-white/40 text-sm shrink-0">chevron_right</span>
          </button>
        </li>
      ))}
    </ul>
  )
}
