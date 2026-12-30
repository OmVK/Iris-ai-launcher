import { create } from 'zustand'
import { getSanitizedOllamaEndpoint } from './AIProviderManager'
import { readPull, withTag } from './ollamaModels'

const OFFLINE = 'Ollama is not running. Start it in Termux with "ollama serve", then try again.'

async function request(path, method, body, signal) {
  let res
  try {
    res = await fetch(`${getSanitizedOllamaEndpoint()}${path}`, {
      method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal,
    })
  } catch (e) {
    throw e.name === 'AbortError' ? e : new Error(OFFLINE)
  }
  if (!res.ok) throw new Error((await res.json().catch(() => null))?.error || `Ollama answered with error ${res.status}.`)
  return res
}

export const deleteOllamaModel = (name) => request('/api/delete', 'DELETE', { model: name, name })

let controller = null

export const useOllamaPull = create((set, get) => ({
  name: '',
  status: '',
  done: 0,
  total: 0,
  error: '',
  finished: 0,

  start: async (rawName) => {
    const name = withTag(rawName)
    if (!name || get().name) return
    controller = new AbortController()
    set({ name, status: 'Connecting', done: 0, total: 0, error: '' })
    try {
      const res = await request('/api/pull', 'POST', { model: name, name }, controller.signal)
      await readPull(res.body, (progress) => set(progress))
      set({ finished: get().finished + 1 })
    } catch (e) {
      if (e.name !== 'AbortError') set({ error: `${name}: ${e.message}` })
    } finally {
      set({ name: '' })
    }
  },

  cancel: () => controller?.abort(),
}))
