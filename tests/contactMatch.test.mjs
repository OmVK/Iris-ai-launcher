import test from 'node:test'
import assert from 'node:assert/strict'
import { explainNoMatch, matchContact, matchSender, sameNumber } from '../src/utils/contactMatch.js'

const rows = (...list) => list.map(([name, number]) => ({ name, number }))

test('Om never matches Tom, and the reply says who was found', () => {
  const m = matchContact('Om', rows(['Tom', '1111'], ['Naomi', '2222']))
  assert.equal(m.status, 'none')
  assert.match(explainNoMatch('Om', m), /No contact is clearly called "Om".*Tom, Naomi/)
})

test('a full name wins over longer names', () => {
  const m = matchContact('om', rows(['Om Kumar', '1'], ['Om', '5551'], ['Tom', '3']))
  assert.deepEqual([m.status, m.name, m.number], ['one', 'Om', '5551'])
})

test('a part of a name counts only when one person has it', () => {
  assert.equal(matchContact('Rahul', rows(['Rahul Sharma', '5551'], ['Tom', '2'])).name, 'Rahul Sharma')
  const m = matchContact('Rahul', rows(['Rahul Sharma', '5551'], ['Rahul Verma', '5552']))
  assert.equal(m.status, 'many')
  assert.match(explainNoMatch('Rahul', m), /Rahul Sharma, Rahul Verma/)
})

test('one person with different numbers is not picked silently, the same number twice is fine', () => {
  const m = matchContact('Mom', rows(['Mom', '5551234567'], ['Mom', '5559999999']))
  assert.equal(m.status, 'numbers')
  assert.match(explainNoMatch('Mom', m), /several numbers/)
  assert.equal(matchContact('Mom', rows(['Mom', '+91 98765 43210'], ['Mom', '098765 43210'])).status, 'one')
  assert.equal(sameNumber('123', '9123'), false)
})

test('accents, emoji, word order and other scripts', () => {
  assert.equal(matchContact('jose', rows(['José ❤️', '5551'])).status, 'one')
  assert.equal(matchContact('Om Kumar', rows(['Om Raj Kumar', '5551'])).status, 'one')
  assert.equal(matchContact('ओम', rows(['ओम शर्मा', '5551'])).status, 'one')
  assert.equal(matchContact('', rows(['Tom', '1'])).status, 'none')
})

test('a notification reply needs one clear sender or its key', () => {
  const list = [
    { key: 'a', title: 'Tom', appName: 'WhatsApp', packageName: 'com.whatsapp' },
    { key: 'b', title: 'Rahul', appName: 'WhatsApp', packageName: 'com.whatsapp' },
    { key: 'c', title: 'Rahul', appName: 'Telegram', packageName: 'org.telegram.messenger' },
  ]
  assert.equal(matchSender('Om', list).status, 'none')
  assert.equal(matchSender('', list).status, 'none')
  assert.equal(matchSender('tom', list).item.key, 'a')
  assert.equal(matchSender('Rahul', list).status, 'many')
  assert.equal(matchSender('c', list).item.key, 'c')
})
