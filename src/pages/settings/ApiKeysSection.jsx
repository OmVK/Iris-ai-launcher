import { useState, useEffect } from 'react'
import SettingsSection from './SettingsSection'
import { SecureStorage } from '../../utils/secureStorage'
import { useAIStore } from '../../stores/aiStore'
import { refreshModels, verifyKey } from '../../utils/modelResolver'

export default function ApiKeysSection({ expandedSections, toggleSection, geminiKey, setGeminiKey, groqKey, setGroqKey, embedded = false }) {
  const [geminiDraft, setGeminiDraft] = useState(geminiKey || '')
  const [groqDraft, setGroqDraft] = useState(groqKey || '')
  const [nvidiaKey, setNvidiaKey] = useState('')
  const [savedNvidia, setSavedNvidia] = useState('')
  const [saveStatus, setSaveStatus] = useState('')
  const [testResult, setTestResult] = useState(null)
  const keyProblems = useAIStore(s => s.keyProblems)
  const setKeyProblem = useAIStore(s => s.setKeyProblem)

  useEffect(() => {
    (async () => {
      const stored = await SecureStorage.getItem('nvidia_api_key') || ''
      setNvidiaKey(stored)
      setSavedNvidia(stored)
    })()
  }, [])

  useEffect(() => { setGeminiDraft(geminiKey || '') }, [geminiKey])
  useEffect(() => { setGroqDraft(groqKey || '') }, [groqKey])

  const handleSaveKeys = async () => {
    const cleanGemini = geminiDraft.trim()
    const cleanGroq = groqDraft.trim()
    const cleanNvidia = (nvidiaKey || '').trim()
    setGeminiKey(cleanGemini)
    setGroqKey(cleanGroq)
    const results = await Promise.allSettled([
      SecureStorage.setItem('gemini_api_key', cleanGemini),
      SecureStorage.setItem('groq_api_key', cleanGroq),
      useAIStore.getState().setNvidiaKey(cleanNvidia),
    ])
    if (cleanNvidia !== savedNvidia) {
      if (cleanNvidia) {
        verifyKey('NVIDIA', cleanNvidia)
          .then(() => refreshModels('NVIDIA', cleanNvidia, { force: true }))
          .catch(e => { if (e.kind === 'key') setKeyProblem('NVIDIA', e.message) })
      }
    }
    setSavedNvidia(cleanNvidia)
    const failures = results.filter(r => r.status === 'rejected')
    if (failures.length > 0) {
      setSaveStatus(`SAVED (${3 - failures.length}/3) — ${failures.length} FAILED`)
    } else {
      setSaveStatus('KEYS SAVED')
    }
    setTimeout(() => setSaveStatus(''), 3500)
  }

  const handleResetKeys = () => {
    setGeminiKey('')
    setGroqKey('')
    setGeminiDraft('')
    setGroqDraft('')
    setNvidiaKey('')
    setSavedNvidia('')
    ;['gemini_api_key', 'groq_api_key', 'nvidia_api_key'].forEach(k => SecureStorage.removeItem(k))
    useAIStore.getState().setNvidiaKey('')
    setSaveStatus('API CREDENTIALS ERASED')
    setTestResult(null)
    setTimeout(() => setSaveStatus(''), 3000)
  }

  const saveVerifiedKey = async (id, key) => {
    if (id === 'GEMINI') setGeminiKey(key)
    else if (id === 'GROQ') setGroqKey(key)
    else {
      await useAIStore.getState().setNvidiaKey(key)
      setSavedNvidia(key)
    }
  }

  const runKeyTest = async (item) => {
    const val = (item.value || '').trim()
    if (!val) {
      setTestResult({ ok: false, label: item.label, text: 'Please paste an API key first.' })
      return
    }
    setTestResult({ loading: true, label: item.label, text: `Verifying ${item.label}...` })
    try {
      const models = await verifyKey(item.id, val)
      const isNew = val !== (item.saved || '').trim()
      if (isNew) await saveVerifiedKey(item.id, val)
      else setKeyProblem(item.id, '')
      setTestResult({
        ok: true,
        label: item.label,
        text: `This key works${isNew ? ' and is saved' : ''}. Live models: ${models.slice(0, 3).join(', ')}`
      })
    } catch (e) {
      if (e.kind === 'key' && val === (item.saved || '').trim()) setKeyProblem(item.id, e.message)
      setTestResult({ ok: false, label: item.label, text: e.kind ? e.message : 'The key could not be checked. Check your internet connection.' })
    }
  }

  const keyEntries = [
    {
      id: 'GEMINI',
      label: 'GEMINI_API_KEY',
      value: geminiDraft,
      saved: geminiKey,
      onChange: setGeminiDraft,
      placeholder: 'Key from Google AI Studio',
    },
    {
      id: 'GROQ',
      label: 'GROQ_API_KEY',
      value: groqDraft,
      saved: groqKey,
      onChange: setGroqDraft,
      placeholder: 'gsk_... (Groq key)',
    },
    {
      id: 'NVIDIA',
      label: 'NVIDIA_NIM_API_KEY',
      value: nvidiaKey,
      saved: savedNvidia,
      onChange: setNvidiaKey,
      placeholder: 'nvapi-... (NVIDIA key)',
    },
  ]

  const badge = saveStatus ? <span className="font-label-caps text-[10px] text-primary-fixed-dim bg-primary-fixed-dim/15 px-2 py-0.5 rounded animate-pulse">{saveStatus}</span> : null

  const body = (
    <div className="space-y-3">
      {saveStatus && (
        <div className="p-2 rounded bg-emerald-500/15 border border-emerald-400/30 text-[10.5px] text-emerald-300 font-mono-data font-bold">
          {saveStatus}
        </div>
      )}

      {testResult && (
        <div className={`p-2 rounded border text-[10px] font-mono-data leading-relaxed ${
          testResult.loading
            ? 'bg-amber-500/10 border-amber-400/30 text-amber-300'
            : testResult.ok
              ? 'bg-emerald-500/10 border-emerald-400/30 text-emerald-300'
              : 'bg-rose-500/10 border-rose-400/30 text-rose-300'
        }`}>
          <span className="font-bold">{testResult.label}: </span>
          <span>{testResult.text}</span>
        </div>
      )}

      {keyEntries.map(k => (
        <div key={k.label} className="flex flex-col gap-1.5">
          <div className="text-[10.5px] text-on-surface-variant flex items-center justify-between">
            <div className="flex items-center gap-1.5">
              <span className="font-mono-data font-bold">{k.label}</span>
              <span className={`text-[10px] font-mono px-1.5 py-0.2 rounded border ${
                keyProblems[k.id]
                  ? 'bg-rose-500/15 border-rose-500/40 text-rose-300'
                  : k.saved?.trim()
                  ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-300'
                  : 'bg-white/5 border-white/15 text-white/40'
              }`}>
                {keyProblems[k.id] ? 'NOT WORKING' : k.saved?.trim() ? 'SAVED' : 'EMPTY'}
              </span>
            </div>
            <button
              type="button"
              onClick={() => runKeyTest(k)}
              className="tap-target px-2 py-0.5 rounded bg-primary-fixed-dim/15 border border-primary-fixed-dim/35 text-primary-fixed-dim font-mono text-[10px] font-bold active:scale-95"
            >
              {k.value?.trim() && k.value.trim() !== (k.saved || '').trim() ? 'VERIFY & SAVE' : 'VERIFY KEY'}
            </button>
          </div>
          <input
            type="password"
            value={k.value}
            onChange={e => k.onChange(e.target.value)}
            placeholder={k.placeholder}
            className="min-h-[40px] bg-black/40 border border-outline-variant/30 rounded px-2.5 py-1.5 text-xs text-primary-fixed-dim focus:outline-none focus:border-primary-fixed-dim font-mono"
          />
          {keyProblems[k.id] && <p className="text-[10.5px] text-rose-300">{keyProblems[k.id]}</p>}
        </div>
      ))}

      <div className="flex gap-2 justify-end pt-1">
        <button type="button" onClick={handleResetKeys} className="min-h-[40px] px-3 py-1.5 rounded hover:bg-white/10 text-on-surface-variant text-[11px] font-mono">WIPE KEYS</button>
        <button type="button" onClick={handleSaveKeys} className="min-h-[40px] px-4 py-1.5 rounded bg-primary-fixed-dim/20 border border-primary-fixed-dim/40 text-primary-fixed-dim text-[11px] font-bold font-mono active:scale-95 transition-transform">SAVE ALL SECURE KEYS</button>
      </div>
    </div>
  )

  if (embedded) return body

  return (
    <SettingsSection title="SECURE API CREDENTIALS" icon="lock" sectionKey="apiKeys" expandedSections={expandedSections} toggleSection={toggleSection} badge={badge}>
      {body}
    </SettingsSection>
  )
}
