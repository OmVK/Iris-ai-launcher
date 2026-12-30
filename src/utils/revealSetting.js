const plain = (text) => String(text || '').replace(/\s+/g, ' ').trim().toLowerCase()
const ownText = (el) => plain([...el.childNodes].filter(n => n.nodeType === 3).map(n => n.textContent).join(''))

function findText(section, text) {
  const wanted = plain(text)
  const all = [...section.querySelectorAll('p, span, label, button, div, h4, strong')].filter(el => !el.classList.contains('material-symbols-outlined'))
  return all.find(el => ownText(el) === wanted) || all.find(el => ownText(el).startsWith(wanted)) || null
}

function rowOf(el, section) {
  let row = el
  const root = section.querySelector('.iris-accordion-grid')
  while (row.parentElement && row.parentElement !== root && root?.contains(row.parentElement)) {
    const parent = row.parentElement
    if (parent.offsetHeight > 150 || parent.offsetHeight >= root.offsetHeight - 24) break
    row = parent
  }
  return row
}

export function revealSetting(scroller, setting) {
  let stopped = false
  let lastTop = null
  let tries = 0
  let timer = 0
  let marked = null

  const show = (el) => {
    const top = el.getBoundingClientRect().top - scroller.getBoundingClientRect().top
    const room = Math.max(96, (scroller.clientHeight - el.offsetHeight) / 3)
    scroller.scrollTo({ top: scroller.scrollTop + top - room, behavior: 'smooth' })
    marked = el
    el.classList.add('setting-found')
    timer = setTimeout(() => el.classList.remove('setting-found'), 2600)
  }

  const step = () => {
    if (stopped) return
    const section = scroller.querySelector(`[data-section="${setting.section}"]`)
    const match = section && (findText(section, setting.find) || (setting.or && findText(section, setting.or)))
    const el = match ? rowOf(match, section) : section
    const top = el ? el.getBoundingClientRect().top + scroller.scrollTop : null
    const settled = top !== null && top === lastTop
    lastTop = top
    tries += 1
    if (el && ((match && settled && tries > 4) || tries > 20)) show(el)
    else if (tries <= 20) timer = setTimeout(step, 70)
  }
  step()

  return () => {
    stopped = true
    clearTimeout(timer)
    marked?.classList.remove('setting-found')
  }
}
