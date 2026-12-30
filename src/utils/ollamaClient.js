import { getSanitizedOllamaEndpoint } from './AIProviderManager'
import { explainBackendError } from './backendChain'

export async function askOllamaPhoto(prompt, base64) {
  try {
    const res = await fetch(`${getSanitizedOllamaEndpoint()}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: localStorage.getItem('ollama_model') || 'gemma2:2b',
        messages: [{ role: 'user', content: prompt, images: [base64] }],
        stream: false,
      }),
    })
    if (!res.ok) throw new Error((await res.json().catch(() => null))?.error || `HTTP ${res.status}`)
    const text = (await res.json())?.message?.content?.trim()
    if (!text) throw new Error('empty answer')
    return text
  } catch (e) {
    throw explainBackendError('OLLAMA', e)
  }
}
