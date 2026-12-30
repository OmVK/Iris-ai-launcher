export function prefers24HourClock() {
  try { return localStorage.getItem('use_24_hour_clock') !== 'false' } catch { return true }
}

export function formatClock(date = new Date(), { seconds = false, use24 = prefers24HourClock() } = {}) {
  const options = { hour: '2-digit', minute: '2-digit', hourCycle: use24 ? 'h23' : 'h12' }
  if (seconds) options.second = '2-digit'
  return date.toLocaleTimeString([], options)
}
