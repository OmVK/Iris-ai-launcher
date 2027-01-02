const LETTERS = { ß: 'ss', æ: 'ae', œ: 'oe', ø: 'o', ł: 'l', đ: 'd', ı: 'i' }

export function nameWords(raw) {
  return String(raw || '')
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036F\uFE00-\uFE0F'‘’`]|\p{Cf}/gu, '')
    .replace(/[ßæœøłđı]/g, (c) => LETTERS[c])
    .split(/[^\p{L}\p{N}\p{M}]+/u)
    .filter((w) => /[\p{L}\p{N}]/u.test(w))
}

const sameWords = (a, b) => a.length > 0 && a.length === b.length && a.every((w, i) => w === b[i])

function containsInOrder(have, wanted) {
  let next = 0
  for (const word of have) if (word === wanted[next]) next++
  return next === wanted.length
}

const digitsOf = (number) => String(number || '').replace(/[^0-9]/g, '').replace(/^0+/, '')

export function sameNumber(a, b) {
  const [short, long] = [digitsOf(a), digitsOf(b)].sort((x, y) => x.length - y.length)
  if (!short) return false
  return short === long || (short.length >= 8 && long.length - short.length <= 3 && long.endsWith(short))
}

function groupByName(rows) {
  const people = new Map()
  for (const row of rows) {
    const key = nameWords(row.name).join(' ')
    const person = people.get(key) || { name: String(row.name).trim(), numbers: [] }
    if (digitsOf(row.number) && !person.numbers.some((n) => sameNumber(n, row.number))) person.numbers.push(row.number)
    people.set(key, person)
  }
  return [...people.values()]
}

export function matchContact(query, rows) {
  const wanted = nameWords(query)
  const known = (Array.isArray(rows) ? rows : []).filter((r) => r && nameWords(r.name).length)
  if (!wanted.length) return { status: 'none', people: [] }
  const exact = known.filter((r) => sameWords(nameWords(r.name), wanted))
  const people = groupByName(exact.length ? exact : known.filter((r) => containsInOrder(nameWords(r.name), wanted)))
  if (!people.length) return { status: 'none', people: groupByName(known).slice(0, 3) }
  if (people.length > 1) return { status: 'many', people }
  if (people[0].numbers.length !== 1) return { status: 'numbers', people }
  return { status: 'one', name: people[0].name, number: people[0].numbers[0], people }
}

function listNames(people) {
  const shown = people.slice(0, 4).map((p) => p.name).join(', ')
  return people.length > 4 ? `${shown} and ${people.length - 4} more` : shown
}

export function explainNoMatch(query, match) {
  const { status, people = [] } = match
  if (status === 'permission') return 'IRIS needs the Contacts permission to find people. Allow it in Android Settings > Apps > IRIS > Permissions, then ask again.'
  if (status === 'failed') return 'IRIS could not read your contacts. Try again, or say the phone number.'
  if (status === 'many') return `More than one contact matches "${query}": ${listNames(people)}. Say the full name.`
  if (status === 'numbers') {
    return people[0].numbers.length
      ? `${people[0].name} has several numbers: ${people[0].numbers.join(', ')}. Say the number you want.`
      : `${people[0].name} has no usable phone number.`
  }
  const near = people.length ? ` The closest I found: ${listNames(people)}.` : ''
  return `No contact is clearly called "${query}".${near} Say the full name or the number.`
}

export function matchSender(query, notifications) {
  const wanted = nameWords(query)
  const all = Array.isArray(notifications) ? notifications.filter(Boolean) : []
  const keyOf = (n) => n.key || n.id || n.packageName
  const raw = String(query || '').trim()
  const direct = raw && all.find((n) => [n.key, n.id].some((k) => k != null && String(k) === raw))
  if (direct) return { status: 'one', item: direct, candidates: [direct] }
  if (!wanted.length) return { status: 'none', candidates: [] }
  const exact = all.filter((n) => sameWords(nameWords(n.title), wanted))
  const found = exact.length ? exact : all.filter((n) => containsInOrder(nameWords(n.title), wanted))
  const distinct = []
  for (const n of found) {
    const isKnown = distinct.some((d) => (d.packageName || d.appName) === (n.packageName || n.appName) && sameWords(nameWords(d.title), nameWords(n.title)))
    if (!isKnown) distinct.push(n)
  }
  const candidates = distinct.map((n) => ({ key: keyOf(n), sender: n.title || '', app: n.appName || n.packageName }))
  if (distinct.length === 1) return { status: 'one', item: distinct[0], candidates }
  return { status: distinct.length ? 'many' : 'none', candidates }
}
