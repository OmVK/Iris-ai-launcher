import { useState, useEffect, useCallback } from 'react'
import SettingsSection from './SettingsSection'
import NanoStatusCard from '../../components/NanoStatusCard'
import useNanoStatus from '../../hooks/useNanoStatus'
import { NANO_STATUS_TEXT } from '../../utils/nanoClient'
import { SecureStorage } from '../../utils/secureStorage'
import { useAIStore } from '../../stores/aiStore'
import { chooseAutomaticModel, getCachedModels, refreshModels } from '../../utils/modelResolver'

export default function LLMBackendSection({ expandedSections, toggleSection, llmBackend, setLlmBackend, embedded = false }) {
  const geminiKey = useAIStore(s => s.geminiKey)
  const groqKey = useAIStore(s => s.groqKey)
  const model = useAIStore(s => s.models[llmBackend])
  const pinned = useAIStore(s => Boolean(s.pinnedModels[llmBackend]))
  const setModel = useAIStore(s => s.setModel)
  const { nano, refresh, download } = useNanoStatus()
  const [modelList, setModelList] = useState([])
  const [syncing, setSyncing] = useState(false)

  const syncModels = useCallback(async (force) => {
    if (llmBackend === 'ONDEVICE') return
    setModelList(getCachedModels(llmBackend))
    const key = llmBackend === 'GEMINI' ? geminiKey : llmBackend === 'GROQ' ? groqKey : await SecureStorage.getItem('nvidia_api_key')
    if (!key) return
    setSyncing(true)
    try {
      setModelList(await refreshModels(llmBackend, key, { force }))
    } finally {
      setSyncing(false)
    }
  }, [llmBackend, geminiKey, groqKey])

  useEffect(() => { syncModels(false) }, [syncModels])

  const choices = [
    { id: '', label: 'Automatic', active: !pinned, note: pinned ? 'SELECT' : 'ACTIVE' },
    ...modelList.slice(0, 12).map(id => ({ id, label: id, active: pinned && model === id, note: model === id ? (pinned ? 'ACTIVE' : 'IN USE') : 'SELECT' })),
  ]

  const content = (
    <>
      <div className="grid grid-cols-2 gap-2">
        {[
          { id: 'ONDEVICE', label: 'Gemini Nano (On-Device)', desc: NANO_STATUS_TEXT[nano.status] || 'Checking this phone...' },
          { id: 'GEMINI', label: 'Google Gemini', desc: 'Auto-Updated Live Models' },
          { id: 'GROQ', label: 'Groq Cloud (Online)', desc: 'Ultra-fast LPU Models' },
          { id: 'NVIDIA', label: 'NVIDIA NIM', desc: 'Accelerated Inference' },
        ].map((backend) => (
          <button
            key={backend.id}
            onClick={() => setLlmBackend(backend.id)}
            className={`p-3 rounded-lg border text-left transition-all active:scale-95 flex flex-col justify-between min-h-18 ${
              llmBackend === backend.id
                ? 'bg-primary-fixed-dim/10 border-primary-fixed-dim/40 text-primary-fixed-dim'
                : 'hover:bg-surface-variant/40 border-outline-variant/20 text-on-surface-variant/70'
            }`}
          >
            <span className="font-bold text-[11px]">{backend.label}</span>
            <span className="text-[10px] text-on-surface-variant/50 mt-1 uppercase">{backend.desc}</span>
          </button>
        ))}
      </div>

      {llmBackend === 'ONDEVICE' && (
        <div className="mt-3">
          <NanoStatusCard nano={nano} onDownload={download} onRefresh={refresh} />
        </div>
      )}

      {llmBackend !== 'ONDEVICE' && (
        <div className="mt-3 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <p className="text-[10px] text-on-surface-variant/50 uppercase font-mono-data truncate">
              AI MODEL ({model || 'AUTOMATIC'})
            </p>
            <button
              type="button"
              onClick={() => syncModels(true)}
              disabled={syncing}
              className="tap-target shrink-0 px-2 py-0.5 rounded bg-primary-fixed-dim/15 border border-primary-fixed-dim/40 text-primary-fixed-dim font-mono-data text-[10px] font-bold active:scale-95"
            >
              {syncing ? 'CHECKING...' : 'REFRESH LIST'}
            </button>
          </div>

          <div className="grid grid-cols-1 gap-1.5 max-h-44 overflow-y-auto pr-1">
            {choices.map(({ id, label, active, note }) => (
              <button
                key={id || 'auto'}
                onClick={() => (id ? setModel(llmBackend, id, true) : chooseAutomaticModel(llmBackend))}
                className={`min-h-[40px] px-3 py-2 rounded border text-left transition-all active:scale-95 flex justify-between items-center gap-2 ${
                  active
                    ? 'bg-primary-fixed-dim/15 border-primary-fixed-dim/50 text-primary-fixed-dim'
                    : 'hover:bg-surface-variant/40 border-outline-variant/20 text-on-surface-variant/70'
                }`}
              >
                <span className="font-mono-data text-[10.5px] font-bold truncate">{label}</span>
                <span className="text-[10px] text-on-surface-variant/40 uppercase shrink-0">{note}</span>
              </button>
            ))}
          </div>

          <p className="text-[10px] text-on-surface-variant/40 font-mono-data">
            Automatic checks the live list every day and moves on when a model is shut down. A model you select is kept until then.
          </p>
        </div>
      )}
    </>
  )

  if (embedded) return <div className="space-y-3">{content}</div>

  return (
    <SettingsSection
      title="AI SERVICE"
      icon="neurology"
      sectionKey="llmBackend"
      expandedSections={expandedSections}
      toggleSection={toggleSection}
      badge={<span className="flex h-2 w-2 rounded-full bg-primary-fixed-dim animate-pulse-cyan" />}
    >
      {content}
    </SettingsSection>
  )
}
