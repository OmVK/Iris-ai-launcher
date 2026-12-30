import { useEffect, useState } from 'react'
import { PHONE_MODELS, formatSize, isInstalled, suggestedModel } from '../../utils/ollamaModels'
import { deleteOllamaModel, useOllamaPull } from '../../utils/ollamaPull'
import { registerOpenPicker } from '../../utils/openPicker'

const CARD = 'rounded-xl border border-white/10 bg-[#020617]/60 p-3'
const BUTTON = 'px-3 py-1.5 rounded-lg bg-[rgba(var(--primary-rgb),0.15)] text-[var(--primary-color)] text-[11px] font-bold active:scale-95 transition-transform disabled:opacity-40'
const QUIET = 'px-3 py-1.5 rounded-lg bg-white/5 text-white/70 text-[11px] active:scale-95 transition-transform'
const TITLE = 'text-[11px] font-bold tracking-wider uppercase text-white/60'

function PullCard() {
  const { name, status, done, total, cancel } = useOllamaPull()
  if (!name) return null
  const percent = total > 0 ? Math.round((done / total) * 100) : 0
  return (
    <div className={`${CARD} space-y-2`} role="status">
      <div className="flex items-center justify-between gap-3">
        <span className="min-w-0 truncate text-[12px] font-bold text-[var(--primary-color)]">Downloading {name}</span>
        <button type="button" onClick={cancel} className={`${QUIET} shrink-0`}>Cancel</button>
      </div>
      <div className="h-1.5 rounded-full bg-white/10 overflow-hidden">
        <div className="h-full bg-[var(--primary-color)] transition-all duration-300" style={{ width: `${percent}%` }} />
      </div>
      <p className="text-[11px] text-white/50">{total > 0 ? `${percent}%, ${formatSize(done) || '0 MB'} of ${formatSize(total)}` : status}</p>
    </div>
  )
}

function InstalledModel({ model, isActive, onUse, onDelete }) {
  const [asking, setAsking] = useState(false)
  const [busy, setBusy] = useState(false)
  const size = formatSize(model.size)

  const remove = async () => {
    setBusy(true)
    await onDelete(model.name)
    setBusy(false)
    setAsking(false)
  }

  return (
    <li className={`${CARD} space-y-2`} data-ollama-model={model.name}>
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <p className="truncate text-[12px] font-bold text-white">{model.name}</p>
          <p className="text-[11px] text-white/50">{size}{isActive ? ', in use' : ''}</p>
        </div>
        {!asking && (
          <div className="flex gap-1.5 shrink-0">
            {!isActive && <button type="button" onClick={onUse} className={BUTTON}>Use</button>}
            <button type="button" onClick={() => setAsking(true)} className={QUIET}>Delete</button>
          </div>
        )}
      </div>
      {asking && (
        <div className="flex items-center justify-between gap-2">
          <p className="text-[11px] text-amber-300">Delete this model and free {size || 'its space'}?</p>
          <div className="flex gap-1.5 shrink-0">
            <button type="button" disabled={busy} onClick={() => setAsking(false)} className={QUIET}>Keep</button>
            <button type="button" disabled={busy} onClick={remove} className="px-3 py-1.5 rounded-lg bg-red-500/20 text-red-300 text-[11px] font-bold disabled:opacity-40">{busy ? 'Deleting...' : 'Delete'}</button>
          </div>
        </div>
      )}
    </li>
  )
}

export default function OllamaManager({ ollamaModels, ollamaStatus, selectedOllamaModel, onSelectModel, onRefresh, onClose }) {
  const [customName, setCustomName] = useState('')
  const [deleteError, setDeleteError] = useState('')
  const pulling = useOllamaPull(s => s.name)
  const pullError = useOllamaPull(s => s.error)
  const start = useOllamaPull(s => s.start)
  const suggested = suggestedModel(navigator.deviceMemory)
  const picks = PHONE_MODELS.filter(m => !isInstalled(ollamaModels, m.id))
  const canClose = ollamaModels.length > 0
  const isOffline = ollamaStatus === 'offline'

  useEffect(() => (canClose ? registerOpenPicker(onClose) : undefined), [canClose, onClose])

  const remove = async (name) => {
    setDeleteError('')
    try {
      await deleteOllamaModel(name)
    } catch (e) {
      setDeleteError(`${name} was not deleted. ${e.message}`)
    }
    await onRefresh()
  }

  const error = deleteError || pullError

  return (
    <div className="flex-1 min-h-0 overflow-y-auto scroll-container p-4 pb-28 font-mono-data bg-[#020617]/80">
      <div className="mx-auto max-w-lg space-y-4">
        <div className="flex items-center justify-between gap-3">
          <h3 className="text-sm tracking-wider uppercase text-[var(--primary-color)]">Ollama models</h3>
          <div className="flex gap-1.5">
            <button type="button" onClick={onRefresh} className={QUIET}>Refresh</button>
            {canClose && <button type="button" onClick={onClose} className={BUTTON}>Back to chat</button>}
          </div>
        </div>

        {isOffline && <p role="alert" className="text-[11px] leading-relaxed text-amber-300">Ollama is not running on this phone. Start it in Termux with &quot;ollama serve&quot;, then tap Refresh.</p>}
        {error && <p role="alert" className="text-[11px] leading-relaxed text-amber-300">{error}</p>}
        <PullCard />

        {canClose && (
          <section className="space-y-2">
            <p className={TITLE}>On this phone</p>
            <ul className="space-y-2">
              {ollamaModels.map(m => (
                <InstalledModel key={m.name} model={m} isActive={m.name === selectedOllamaModel} onUse={() => onSelectModel(m.name)} onDelete={remove} />
              ))}
            </ul>
          </section>
        )}

        <section className="space-y-2">
          <p className={TITLE}>Download, sized for phones</p>
          <ul className="space-y-2">
            {picks.map(m => (
              <li key={m.id} className={`${CARD} flex items-center justify-between gap-2`}>
                <div className="min-w-0">
                  <p className="text-[12px] font-bold text-white">
                    {m.id}
                    {m.id === suggested && <span className="ml-2 text-[10px] text-[var(--primary-color)]">SUGGESTED</span>}
                  </p>
                  <p className="text-[11px] text-white/50">About {formatSize(m.size)}. {m.desc}.</p>
                </div>
                <button type="button" disabled={Boolean(pulling)} onClick={() => start(m.id)} className={`${BUTTON} shrink-0`}>Download</button>
              </li>
            ))}
          </ul>
        </section>

        <form onSubmit={(e) => { e.preventDefault(); start(customName) }} className={`${CARD} space-y-2`}>
          <label htmlFor="ollama-custom" className="block text-[11px] text-white/50">Another model from ollama.com/library. Models above 4B are usually too big for a phone.</label>
          <div className="flex gap-1.5">
            <input
              id="ollama-custom"
              type="text"
              autoCapitalize="none"
              autoCorrect="off"
              value={customName}
              onChange={e => setCustomName(e.target.value)}
              placeholder="name:size"
              className="flex-1 min-w-0 rounded-lg border border-white/10 bg-white/5 px-3 py-1.5 text-[12px] text-white placeholder:text-white/30 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-fixed-dim/70"
            />
            <button type="submit" disabled={Boolean(pulling) || !customName.trim()} className={`${BUTTON} shrink-0`}>Download</button>
          </div>
        </form>
      </div>
    </div>
  )
}
