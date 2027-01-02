export function lockMessage(name, { added, hasPin }) {
  const app = String(name).toUpperCase()
  if (!added) return `${app} IS ALREADY LOCKED`
  return hasPin
    ? `${app} SECURED IN VAULT`
    : `${app} LOCKED. NO PIN YET: SET ONE IN SETTINGS, APP LOCK`
}
