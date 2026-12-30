import { useCallback, useEffect, useRef, useState } from 'react'
import { GenAI } from '../components/GenAIPlugin'

export default function useNanoStatus() {
  const [nano, setNano] = useState({ status: null, downloadedBytes: 0, totalBytes: 0, error: '' })
  const mountedRef = useRef(true)

  const update = useCallback((next) => {
    if (mountedRef.current) setNano(prev => ({ ...prev, ...next }))
  }, [])

  const refresh = useCallback(async () => {
    const result = await GenAI.getStatus()
    update({ error: '', ...result })
  }, [update])

  const download = useCallback(async () => {
    update({ status: 'downloading', downloadedBytes: 0, totalBytes: 0, error: '' })
    try {
      await GenAI.download()
    } catch (e) {
      update({ status: 'downloadable', error: e?.message || 'The download could not start.' })
    }
  }, [update])

  useEffect(() => {
    mountedRef.current = true
    refresh()
    const listener = Promise.resolve(GenAI.onDownload(({ state, downloadedBytes, totalBytes, error }) => {
      if (state === 'progress') update({ status: 'downloading', downloadedBytes, totalBytes })
      else if (state === 'completed') refresh()
      else update({ status: 'downloadable', error: error || 'The download failed.' })
    }))
    listener.catch(() => {})
    return () => {
      mountedRef.current = false
      listener.then(l => l?.remove?.()).catch(() => {})
    }
  }, [refresh, update])

  return { nano, refresh, download }
}
