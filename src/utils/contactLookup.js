import { searchContacts } from '../components/LauncherPlugin'
import { matchContact, nameWords } from './contactMatch'

const LIMIT = 200

export async function findContact(query) {
  const name = String(query || '').trim()
  const longest = nameWords(name).sort((a, b) => b.length - a.length)[0]
  if (!longest) return { status: 'none', people: [] }

  const found = await searchContacts(name, LIMIT)
  if (found.failed) return { status: found.needsPermission ? 'permission' : 'failed', people: [] }
  const direct = matchContact(name, found.people)
  if (direct.status !== 'none') return direct

  for (const wider of [longest, '']) {
    const match = matchContact(name, (await searchContacts(wider, LIMIT)).people)
    if (match.status !== 'none') return match
  }
  return direct
}
