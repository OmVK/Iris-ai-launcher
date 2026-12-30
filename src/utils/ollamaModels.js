const GB = 1e9

export const PHONE_MODELS = [
  { id: 'gemma3:1b', size: 0.8 * GB, desc: 'Smallest and fastest', tier: 'LOW' },
  { id: 'deepseek-r1:1.5b', size: 1.1 * GB, desc: 'Thinks before it answers' },
  { id: 'qwen3:1.7b', size: 1.4 * GB, desc: 'Good for many languages', tier: 'MEDIUM' },
  { id: 'llama3.2:3b', size: 2 * GB, desc: 'Good all-round chat', tier: 'HIGH' },
  { id: 'qwen3:4b', size: 2.5 * GB, desc: 'Smarter, but slower' },
  { id: 'gemma3:4b', size: 3.3 * GB, desc: 'Can also read photos' },
]

export function suggestedModel(memoryGb = 4) {
  const tier = memoryGb >= 8 ? 'HIGH' : memoryGb >= 4 ? 'MEDIUM' : 'LOW'
  return PHONE_MODELS.find(m => m.tier === tier).id
}

export function formatSize(bytes) {
  if (!(bytes > 0)) return ''
  return bytes >= GB ? `${(bytes / GB).toFixed(1)} GB` : `${Math.max(1, Math.round(bytes / 1e6))} MB`
}

export const withTag = (name) => {
  const clean = String(name || '').trim()
  return !clean || clean.split('/').pop().includes(':') ? clean : `${clean}:latest`
}

export const isInstalled = (models, name) => models.some(m => m.name === withTag(name))

export async function readPull(stream, onProgress) {
  const reader = stream.getReader()
  const decoder = new TextDecoder()
  let text = ''
  let status = ''
  const readLine = (line) => {
    if (!line.trim()) return
    const update = JSON.parse(line)
    if (update.error) throw new Error(/does not exist|not found/i.test(update.error) ? 'This model was not found. Check the name on ollama.com/library.' : update.error)
    status = update.status || status
    onProgress({ status, done: update.completed || 0, total: update.total || 0 })
  }
  for (;;) {
    const { done, value } = await reader.read()
    text += done ? decoder.decode() : decoder.decode(value, { stream: true })
    const lines = text.split('\n')
    text = done ? '' : lines.pop()
    lines.forEach(readLine)
    if (done) break
  }
  if (status !== 'success') throw new Error('The download stopped before it was finished.')
}
