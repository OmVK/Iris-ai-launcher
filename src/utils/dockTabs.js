const DROP_ORDER = ['iris_tools', 'widgets']

export function pickDockTabs(tabs, count) {
  const dropped = new Set(DROP_ORDER.slice(0, Math.max(0, tabs.length - count)))
  return tabs.filter(tab => !dropped.has(tab.id))
}
