const INVALID = 'Enter a valid IP address, for example 8.8.8.8.'
const PRIVATE = 'This is a private or reserved address, so it has no public location.'
const OFFLINE = 'IP lookup is not available right now. Check your connection and try again.'

export function isIpAddress(value) {
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(value)) return value.split('.').every(part => Number(part) <= 255)
  return value.includes(':') && /^[0-9a-f:.]+$/i.test(value)
}

function countryName(code) {
  try {
    return new Intl.DisplayNames(['en'], { type: 'region' }).of(code) || code
  } catch {
    return code
  }
}

async function fromIpinfo(target, fetchFn) {
  const res = await fetchFn(target ? `https://ipinfo.io/${encodeURIComponent(target)}/json` : 'https://ipinfo.io/json')
  const data = await res.json()
  if (data.bogon) return { error: PRIVATE }
  if (data.error || !data.ip) throw new Error('ipinfo lookup failed')
  const [latitude = '—', longitude = '—'] = (data.loc || '').split(',').filter(Boolean)
  return { info: {
    ip: data.ip, city: data.city, region: data.region,
    country_name: data.country && countryName(data.country), country_code: data.country,
    org: data.org, latitude, longitude, timezone: data.timezone, postal: data.postal,
  } }
}

async function fromIpwhois(target, fetchFn) {
  const res = await fetchFn(`https://ipwho.is/${encodeURIComponent(target)}`)
  const data = await res.json()
  if (!data.success) return { error: /reserved|private/i.test(data.message || '') ? PRIVATE : OFFLINE }
  const { asn, org, isp } = data.connection || {}
  return { info: {
    ip: data.ip, city: data.city, region: data.region,
    country_name: data.country, country_code: data.country_code,
    org: [asn && `AS${asn}`, isp || org].filter(Boolean).join(' ') || undefined,
    latitude: data.latitude ?? '—', longitude: data.longitude ?? '—',
    timezone: data.timezone?.id, postal: data.postal,
  } }
}

export async function lookupIp(input, fetchFn = (...args) => fetch(...args)) {
  const target = (input || '').trim()
  if (target && !isIpAddress(target)) return { error: INVALID }
  for (const lookup of [fromIpinfo, fromIpwhois]) {
    try {
      return await lookup(target, fetchFn)
    } catch {}
  }
  return { error: OFFLINE }
}
