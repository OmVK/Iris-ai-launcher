import { useState, useEffect, useCallback } from 'react'
import SettingsSection from './SettingsSection'
import NanoStatusCard from '../../components/NanoStatusCard'
import useNanoStatus from '../../hooks/useNanoStatus'
import { NANO_STATUS_TEXT } from '../../utils/nanoClient'
import { useAIStore } from '../../stores/aiStore'
import {
  getCachedGeminiModels,
  getCachedGroqModels,
  fetchLiveGeminiModels,
  fetchLiveGroqModels,
} from '../../utils/modelResolver'

export default function LLMBackendSection({ expandedSections, toggleSection, llmBackend, setLlmBackend, geminiModel, setGeminiModel, embedded = false }) {
  const { geminiKey, groqKey, groqModel, setGroqModel } = useAIStore()
  const { nano, refresh, download } = useNanoStatus()
  const [geminiModels, setGeminiModels] = useState(() => getCachedGeminiModels())
  const [groqModels, setGroqModels] = useState(() => getCachedGroqModels())
  const [syncing, setSyncing] = useState(false)
  const [syncMsg, setSyncMsg] = useState('')

  const syncLiveModels = useCallback(async (showFeedback = false) => {
    setSyncing(true)
    try {
      if (geminiKey) {
        const list = await fetchLiveGeminiModels(geminiKey)
        setGeminiModels(list)
        if (list.length > 0 && !list.includes(geminiModel)) {
          setGeminiModel(list[0])
        }
      }
      if (groqKey) {
        const list = await fetchLiveGroqModels(groqKey)
        setGroqModels(list)
        if (list.length > 0 && !list.includes(groqModel)) {
          setGroqModel(list[0])
        }
      }
      if (showFeedback) {
        setSyncMsg('AUTO-SYNCED!')
        setTimeout(() => setSyncMsg(''), 2500)
      }
    } finally {
      setSyncing(false)
    }
  }, [geminiKey, groqKey, geminiModel, groqModel, setGeminiModel, setGroqModel])

  useEffect(() => {
    if (geminiKey || groqKey) {
      syncLiveModels(false)
    }
  }, [geminiKey, groqKey, syncLiveModels])

  const content = (
    <>
      <div className="grid grid-cols-2 gap-2">
        {[
          { id: 'OLLAMA', label: 'Ollama Engine (Local)', desc: 'Your own computer, never online' },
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

      {(llmBackend === 'GEMINI' || llmBackend === 'GROQ') && (
        <div className="mt-3 space-y-2">
          <div className="flex items-center justify-between">
            <p className="text-[10px] text-on-surface-variant/50 uppercase font-mono-data">
              {llmBackend === 'GEMINI' ? `ACTIVE GEMINI MODEL (${geminiModel})` : `ACTIVE GROQ MODEL (${groqModel})`}
            </p>
            <button
              type="button"
              onClick={() => syncLiveModels(true)}
              disabled={syncing}
              className="px-2 py-0.5 rounded bg-primary-fixed-dim/15 border border-primary-fixed-dim/40 text-primary-fixed-dim font-mono-data text-[10px] font-bold active:scale-95"
            >
              {syncing ? 'SYNCING...' : syncMsg || '🔄 AUTO-SYNCED'}
            </button>
          </div>

          <div className="grid grid-cols-1 gap-1.5 max-h-44 overflow-y-auto pr-1">
            {(llmBackend === 'GEMINI' ? geminiModels : groqModels).slice(0, 10).map((mId) => {
              const isSelected = llmBackend === 'GEMINI' ? geminiModel === mId : groqModel === mId
              return (
                <button
                  key={mId}
                  onClick={() => (llmBackend === 'GEMINI' ? setGeminiModel(mId) : setGroqModel(mId))}
                  className={`px-3 py-2 rounded border text-left transition-all active:scale-95 flex justify-between items-center ${
                    isSelected
                      ? 'bg-primary-fixed-dim/15 border-primary-fixed-dim/50 text-primary-fixed-dim'
                      : 'hover:bg-surface-variant/40 border-outline-variant/20 text-on-surface-variant/70'
                  }`}
                >
                  <span className="font-mono-data text-[10.5px] font-bold truncate">{mId}</span>
                  <span className="text-[10px] text-on-surface-variant/40 uppercase shrink-0">
                    {isSelected ? 'ACTIVE' : 'SELECT'}
                  </span>
                </button>
              )
            })}
          </div>

          <p className="text-[10px] text-on-surface-variant/40 font-mono-data">
            100% Automatic: Discontinued models are automatically removed and replaced with the latest available model system-wide.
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
