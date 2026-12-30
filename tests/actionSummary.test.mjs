import test from 'node:test'
import assert from 'node:assert/strict'
import { actionSummary } from '../src/utils/actionSummary.js'

const HEAD = '\n[REAL-TIME DEVICE OS ACTIONS EXECUTED BY IRIS]:\n'

test('instructions for the AI are never shown to the user', () => {
  assert.equal(actionSummary(`${HEAD}- 12*4 = 48.\nIMPORTANT: These actions have ALREADY been physically executed.`), '- 12*4 = 48.')
  assert.equal(actionSummary(`${HEAD}- Torch on\n- Volume 50%\nConfirm these completed hardware/OS actions clearly and concisely in your response.`), '- Torch on\n- Volume 50%')
  assert.equal(actionSummary(''), '')
})
