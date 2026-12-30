import test from 'node:test'
import assert from 'node:assert/strict'
import { safeEvaluate } from '../src/utils/safeMath.js'

test('safeEvaluate handles precedence, parentheses, decimals, and unary minus', () => {
  assert.equal(safeEvaluate('2 + 3 * 4'), 14)
  assert.equal(safeEvaluate('(2 + 3) * 4'), 20)
  assert.equal(safeEvaluate('10 / 4 + 0.5'), 3)
  assert.equal(safeEvaluate('-5 + 12'), 7)
  assert.equal(safeEvaluate('-(2 + 3) * 2'), -10)
})

test('safeEvaluate rejects division by zero, invalid syntax, and code injection', () => {
  assert.ok(Number.isNaN(safeEvaluate('1 / 0')))
  assert.ok(Number.isNaN(safeEvaluate('2 + ')))
  assert.ok(Number.isNaN(safeEvaluate('(2 + 3')))
  assert.ok(Number.isNaN(safeEvaluate('process.exit(1)')))
  assert.ok(Number.isNaN(safeEvaluate('alert(1)')))
  assert.ok(Number.isNaN(safeEvaluate('')))
  assert.ok(Number.isNaN(safeEvaluate(null)))
  assert.ok(Number.isNaN(safeEvaluate(42)))
})

test('safeEvaluate supports remainder and right-associative powers', () => {
  assert.equal(safeEvaluate('10 % 3'), 1)
  assert.equal(safeEvaluate('2 ^ 3 ^ 2'), 512)
  assert.equal(safeEvaluate('-2 ^ 2'), -4)
})
