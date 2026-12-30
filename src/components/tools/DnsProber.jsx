import React, { useState } from 'react'
import { pingHost } from '../LauncherPlugin'
import { averageMs, cleanHost, dnsEmptyMessage, dnsStatusLabel } from '../../utils/networkTools'

export default function DnsProber({ glassBg }) {
  const [domain, setDomain] = useState('google.com')
  const [recordType, setRecordType] = useState('A')
  const [loading, setLoading] = useState(false)
  const [dnsResults, setDnsResults] = useState(null)
  const [pinging, setPinging] = useState(false)
  const [ping, setPing] = useState(null)

  const resolveDns = async () => {
    const host = cleanHost(domain)
    if (!host) return
    const type = recordType
    setLoading(true)
    setDnsResults(null)
    try {
      const url = `https://dns.google/resolve?name=${encodeURIComponent(host)}&type=${type}`
      const res = await fetch(url)
      setDnsResults({ host, type, data: await res.json() })
    } catch (e) {
      setDnsResults({ host, type, error: 'DNS resolution failed: ' + e.message })
    } finally {
      setLoading(false)
    }
  }

  const timeWebsite = async (host) => {
    const target = host.includes(':') ? `[${host}]` : host
    const start = performance.now()
    try {
      await fetch(`https://${target}/favicon.ico?_r=${Date.now()}`, { mode: 'no-cors', cache: 'no-store', signal: AbortSignal.timeout(5000) })
      return Math.round(performance.now() - start)
    } catch {
      return null
    }
  }

  const runPing = async () => {
    const host = cleanHost(domain)
    if (!host) return
    setPinging(true)
    setPing(null)
    const real = await pingHost(host)
    if (real?.samples?.some(ms => ms !== null)) {
      setPing({ host, method: 'PING', samples: real.samples, done: true })
      setPinging(false)
      return
    }
    const samples = []
    const connected = await timeWebsite(host)
    if (connected === null) {
      setPing({ host, method: 'NONE', samples, done: true })
      setPinging(false)
      return
    }
    for (let i = 0; i < 4; i++) {
      samples.push(await timeWebsite(host))
      setPing({ host, method: 'WEBSITE', samples: [...samples], done: i === 3 })
      await new Promise(r => setTimeout(r, 200))
    }
    setPinging(false)
  }

  return (
    <div className="space-y-4 font-mono-data text-xs">
      {/* Target Domain Input */}
      <div className="p-4 rounded-xl border border-white/10 space-y-3" style={{ backgroundColor: glassBg }}>
        <div className="flex flex-col gap-1.5">
          <label className="text-[10.5px] text-white/50 tracking-widest uppercase font-bold">TARGET HOST / DOMAIN</label>
          <div className="flex gap-2">
            <input
              type="text"
              value={domain}
              onChange={e => setDomain(e.target.value)}
              placeholder="e.g. google.com or 1.1.1.1"
              className="flex-1 bg-black/50 border border-white/15 rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-cyan-400 font-mono"
            />
            <button
              onClick={runPing}
              disabled={pinging || !domain}
              className="px-3 py-2 bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-300 border border-emerald-500/30 rounded-lg text-[11px] uppercase tracking-wider font-bold transition-all disabled:opacity-50 flex items-center gap-1"
            >
              <span className="material-symbols-outlined text-xs">network_ping</span>
              {pinging ? 'PINGING' : 'PING'}
            </button>
          </div>
        </div>

        {/* Record Type Selectors */}
        <div className="flex flex-wrap gap-1.5 pt-1">
          {['A', 'AAAA', 'MX', 'TXT', 'CNAME', 'NS'].map(t => (
            <button
              key={t}
              onClick={() => setRecordType(t)}
              className={`px-3 py-1 rounded text-[11px] font-mono tracking-wider transition-all border ${
                recordType === t
                  ? 'bg-cyan-500/25 border-cyan-400 text-cyan-300 font-bold'
                  : 'bg-black/30 border-white/5 text-white/50 hover:text-white'
              }`}
            >
              {t}
            </button>
          ))}
          <button
            onClick={resolveDns}
            disabled={loading || !domain}
            className="ml-auto px-4 py-1 bg-cyan-500 hover:bg-cyan-400 text-black font-bold rounded text-[11px] tracking-widest uppercase transition-all disabled:opacity-50"
          >
            {loading ? 'QUERYING...' : 'RESOLVE DNS'}
          </button>
        </div>
      </div>

      {/* Ping Results Banner */}
      {ping && (
        <div className="p-3 rounded-xl border border-emerald-500/30 bg-emerald-950/20 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <span className="material-symbols-outlined text-emerald-400 text-base">speed</span>
            <div className="min-w-0">
              <span className="text-[11px] text-emerald-300 font-bold uppercase tracking-wider">
                {ping.method === 'PING' ? 'Ping time' : ping.method === 'WEBSITE' ? 'Website reply time' : 'No reply'}
              </span>
              <p className="text-[10.5px] text-white/60 break-words">
                {ping.host}{ping.samples.length > 0 ? `: ${ping.samples.map(ms => ms === null ? 'lost' : `${ms}ms`).join(', ')}` : ' did not answer. It may be offline or ignore ping requests.'}
              </p>
            </div>
          </div>
          {ping.done && averageMs(ping.samples) !== null && (
            <div className="text-right shrink-0">
              <span className="text-lg font-bold font-mono text-emerald-400">{averageMs(ping.samples)}ms</span>
              <span className="block text-[10px] text-white/40 uppercase">Average</span>
            </div>
          )}
        </div>
      )}

      {/* DNS Results Display */}
      {dnsResults && (
        <div className="p-4 rounded-xl border border-white/10 bg-black/40 space-y-2">
          <div className="flex items-center justify-between border-b border-white/10 pb-2">
            <span className="text-[11px] text-cyan-400 font-bold tracking-widest uppercase">DNS ANSWERS ({dnsResults.type}) {dnsResults.host}</span>
            <span className="text-[10.5px] text-white/40">{dnsResults.data ? dnsStatusLabel(dnsResults.data.Status) : 'FAILED'}</span>
          </div>

          {dnsResults.error ? (
            <p className="text-red-400 text-xs py-2">{dnsResults.error}</p>
          ) : !dnsResults.data.Answer?.length ? (
            <p className="text-white/40 text-xs py-2">{dnsEmptyMessage(dnsResults)}</p>
          ) : (
            <div className="space-y-1.5 pt-1">
              {dnsResults.data.Answer.map((ans, idx) => (
                <div key={idx} className="p-2 rounded bg-white/5 border border-white/5 flex items-center justify-between text-xs">
                  <span className="font-mono text-white/90 truncate max-w-[240px]">{ans.data}</span>
                  <span className="text-[10.5px] font-mono text-white/40">TTL {ans.TTL}s</span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  )
}
