import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { SECTIONS, SETTINGS, searchSettings } from '../src/utils/settingsIndex.js'

const dir = new URL('../src/pages/settings/', import.meta.url)
const flat = (text) => text.replace(/&amp;/g, '&').replace(/\s+/g, ' ').toLowerCase()
const files = Object.fromEntries(readdirSync(dir).map(f => [f, readFileSync(new URL(f, dir), 'utf8')]))
const owner = Object.fromEntries(Object.keys(SECTIONS).map(key => [key, Object.keys(files).find(f => files[f].includes(`sectionKey="${key}"`))]))
const parts = {
  irisAssistantHub: ['LLMBackendSection.jsx', 'VoiceSettingsSection.jsx', 'ApiKeysSection.jsx'],
  backupRestore: ['AutoBackupPanel.jsx'],
}
const source = (key) => flat([owner[key], ...(parts[key] || [])].map(f => files[f]).join(' '))
const first = (query) => searchSettings(query)[0]?.label

test('every result points to text that is really in its section', () => {
  for (const s of SETTINGS) {
    for (const text of [s.find, s.or].filter(Boolean)) assert.ok(source(s.section).includes(flat(text)), `${s.id}: ${text}`)
  }
  assert.equal(new Set(SETTINGS.map(s => s.id)).size, SETTINGS.length)
})

test('every switch and slider can be found', () => {
  const known = SETTINGS.map(s => flat(s.find))
  const skipped = ['hands-free voice wake']
  for (const [name, code] of Object.entries(files)) {
    if (name === 'NeuralSkillsSection.jsx') continue
    for (const [, label] of code.matchAll(/<Setting(?:Toggle|Slider)\b[^>]*?\slabel="([^"]+)"/g)) {
      if (skipped.includes(flat(label))) continue
      assert.ok(known.some(k => flat(label).startsWith(k)), `${name}: ${label}`)
    }
  }
})

test('everyday words find the right setting first', () => {
  assert.equal(first('text size'), 'Text size')
  assert.equal(first('font'), 'Text size')
  assert.equal(first('dark mode'), 'Dark glass theme')
  assert.equal(first('vibration'), 'Vibration')
  assert.equal(first('update'), 'Check for updates')
  assert.equal(first('api keys'), 'Gemini API key')
  assert.equal(first('power save'), 'Battery and performance')
  assert.equal(first('copilot'), 'Copilot on or off')
  assert.equal(first('backup'), 'Automatic backup')
  assert.equal(first('font drawer'), 'Drawer text size')
})

test('nothing is shown for an empty or unknown search, or a locked vault', () => {
  assert.deepEqual(searchSettings('   '), [])
  assert.deepEqual(searchSettings('zzzz'), [])
  assert.ok(searchSettings('vault auto-lock').length > 0)
  assert.ok(searchSettings('vault', { hiddenSections: ['vaultLock'] }).every(s => s.section !== 'vaultLock'))
})
