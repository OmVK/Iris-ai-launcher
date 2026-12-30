import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const java = (name) => readFileSync(new URL(`../android/app/src/main/java/com/stitch/iris/launcher/${name}.java`, import.meta.url), 'utf8')
const copilot = java('IrisFloatingCopilot')
const bridge = java('LauncherPlugin')

const body = (signature) => {
  const start = copilot.indexOf(signature)
  assert.ok(start > 0, signature)
  return copilot.slice(start, copilot.indexOf('\n    }\n', start))
}

test('automatic replies are off unless the user turned them on', () => {
  assert.match(copilot, /private volatile boolean autoReplies = false;/)
  assert.match(copilot, /getBoolean\(KEY_AUTO_REPLIES, false\)/)
  assert.match(bridge, /getBoolean\(IrisFloatingCopilot\.KEY_AUTO_REPLIES, false\)/)
  assert.match(bridge, /putBoolean\(IrisFloatingCopilot\.KEY_AUTO_REPLIES/)
})

test('incoming messages are checked before anything is sent', () => {
  const code = body('private void handleIncomingReplyableNotification(')
  const gate = code.indexOf('!autoReplies')
  assert.ok(gate > 0 && gate < code.indexOf('queryLLMDirect'))
})

test('the keyboard bar offers a button before sending a chat', () => {
  const code = body('private void evaluateKeyboardBarContent(')
  const gate = code.indexOf('if (!autoReplies && !requestedByUser)')
  assert.ok(gate > 0 && gate < code.indexOf('queryLLMDirect'))
})

test('only the Suggest replies button may ask for a chat to be sent', () => {
  const calls = copilot.match(/evaluateKeyboardBarContent\(true\)/g)
  assert.equal(calls.length, 1)
  assert.match(body('private void renderKbBarReplyOffer('), /evaluateKeyboardBarContent\(true\)/)
})
