export function withoutCustomLabel(app) {
  if (!app.customLabel) return app
  const next = { ...app, label: app.baseLabel || app.label }
  delete next.baseLabel
  delete next.customLabel
  return next
}

export function withCustomLabel(app, name) {
  const original = withoutCustomLabel(app)
  const label = (name || '').trim().replace(/\s+/g, ' ').slice(0, 40)
  if (!label || label === original.label) return original
  return { ...original, baseLabel: original.label, customLabel: label, label }
}

export function appMatchesQuery(app, query) {
  return [app.label, app.baseLabel, app.packageId].some(text => (text || '').toLowerCase().includes(query))
}
