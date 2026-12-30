export function cleanHost(input) {
  const host = (input || '').trim().replace(/^[a-z][a-z0-9+.-]*:\/\//i, '').split(/[/?#]/)[0]
  if (host.startsWith('[')) return host.slice(1).split(']')[0]
  return host.split(':').length === 2 ? host.split(':')[0] : host
}

const DNS_STATUS = {
  0: 'OK',
  1: 'BAD QUERY',
  2: 'SERVER FAILURE',
  3: 'DOMAIN NOT FOUND',
  5: 'REFUSED',
}

export function dnsStatusLabel(code) {
  return DNS_STATUS[code] || `CODE ${code}`
}

export function dnsEmptyMessage({ host, type, data }) {
  if (data.Status === 3) return `The domain ${host} does not exist.`
  if (data.Status !== 0) return `The DNS server could not answer for ${host}.`
  return `No ${type} records found for ${host}.`
}

export function averageMs(samples) {
  const replies = samples.filter(ms => ms !== null)
  return replies.length ? Math.round(replies.reduce((a, b) => a + b, 0) / replies.length) : null
}

const WIFI_SECURITY = {
  OPEN: 'None (open network)',
  WEP: 'WEP (outdated)',
  WPA2: 'WPA/WPA2',
  WPA3: 'WPA3',
  OWE: 'Encrypted, no password',
  ENTERPRISE: 'Enterprise',
  OTHER: 'Other',
}

export function wifiSecurityLabel(type) {
  return WIFI_SECURITY[type] || 'Not reported'
}

export function rateWifi(data) {
  if (!data.isConnected && !data.isWifi) return { label: 'OFFLINE', tone: 'none' }
  if (!data.isWifi) return { label: 'NOT ON WI-FI', tone: 'none' }
  const open = (data.portsScanned || []).filter(p => p.status === 'OPEN').map(p => p.port)
  if (data.securityType === 'OPEN') return { label: 'NO WI-FI PASSWORD', tone: 'bad' }
  if (data.securityType === 'WEP') return { label: 'WEAK WI-FI SECURITY', tone: 'bad' }
  if (open.includes(23)) return { label: 'RISK: TELNET OPEN', tone: 'bad' }
  if (open.includes(22) || open.length >= 3) return { label: 'REVIEW OPEN PORTS', tone: 'warn' }
  if (!WIFI_SECURITY[data.securityType]) return { label: 'WI-FI SECURITY UNKNOWN', tone: 'warn' }
  return { label: 'NO PROBLEMS FOUND', tone: 'good' }
}
