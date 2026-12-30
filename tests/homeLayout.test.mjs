import test from 'node:test'
import assert from 'node:assert/strict'
import { cellAtPoint, flowPlacements, movePlacement, resizePlacement, resolvePlacements, rowsThatFit, toStoredLayout, widgetSpan } from '../src/utils/homeLayout.js'

const apps = (n) => Array.from({ length: n }, (_, i) => ({ packageId: `app${i}` }))
const widget = (id, w, h) => ({ widget: { id, w, h } })
const grid = { columns: 5, rows: 5, pages: 1 }
const at = (spot) => [spot.p, spot.c, spot.r]

function assertNoOverlap(placements) {
  const cells = new Set()
  for (const { p, c, r, w, h } of Object.values(placements)) {
    for (let x = c; x < c + w; x++) for (let y = r; y < r + h; y++) {
      const cell = `${p}/${x}/${y}`
      assert.ok(!cells.has(cell), `two items share ${cell}`)
      cells.add(cell)
    }
  }
}

test('the first drag starts from the layout already on screen', () => {
  const centered = flowPlacements(apps(7), grid)
  assert.deepEqual(at(centered.app0), [0, 0, 1])
  assert.deepEqual(at(centered.app6), [0, 1, 2])
  assert.deepEqual(at(flowPlacements(apps(7), { ...grid, rows: 8, flowRows: 5 }).app0), [0, 0, 3])
  assert.deepEqual(at(flowPlacements(apps(7), { ...grid, bottom: true }).app0), [0, 0, 2])
  const paged = flowPlacements(apps(30), { ...grid, pages: 2 })
  assert.deepEqual(at(paged.app25), [1, 0, 2])
})

test('an app moves to an empty cell and swaps with an occupied one', () => {
  const start = flowPlacements(apps(3), grid)
  const moved = movePlacement(start, 'app0', { p: 0, c: 4, r: 4 }, grid)
  assert.deepEqual(at(moved.app0), [0, 4, 4])
  assert.deepEqual(moved.app1, start.app1)
  const swapped = movePlacement(start, 'app0', start.app2, grid)
  assert.deepEqual(at(swapped.app0), at(start.app2))
  assert.deepEqual(at(swapped.app2), at(start.app0))
  assert.equal(movePlacement(start, 'app0', start.app0, grid), null)
})

test('stored places survive, new apps take a free cell and missing apps leave no gap for others to fall into', () => {
  const layout = { app0: { p: 0, c: 3, r: 3 }, gone: { p: 0, c: 0, r: 0 } }
  const placed = resolvePlacements(apps(2), layout, grid)
  assert.deepEqual(at(placed.app0), [0, 3, 3])
  assert.deepEqual(at(placed.app1), [0, 0, 0])
})

test('a smaller grid or fewer pages never hides or stacks an app', () => {
  const layout = Object.fromEntries(apps(20).map((a, i) => [a.packageId, { p: i % 3, c: i % 10, r: i % 9 }]))
  for (const small of [{ columns: 4, rows: 4, pages: 1 }, { columns: 5, rows: 4, pages: 2 }, { columns: 10, rows: 10, pages: 5 }]) {
    const placed = resolvePlacements(apps(20), layout, small)
    assert.equal(Object.keys(placed).length, 20)
    assertNoOverlap(placed)
    for (const s of Object.values(placed)) assert.ok(s.p < small.pages && s.c + s.w <= small.columns)
  }
})

test('damaged saved places are ignored', () => {
  const layout = { app0: { p: 'x', c: -1, r: 1.5 }, app1: null, app2: { p: 0, c: 1, r: 1 }, app3: { p: 0, c: 1, r: 1 } }
  const placed = resolvePlacements(apps(4), layout, grid)
  assert.equal(Object.keys(placed).length, 4)
  assertNoOverlap(placed)
})

test('more apps than cells still all fit and can swap below the grid', () => {
  const start = flowPlacements(apps(28), grid)
  const swapped = movePlacement(start, 'app0', start.app27, grid)
  const again = resolvePlacements(apps(28), toStoredLayout(swapped), grid)
  assert.deepEqual(again, swapped)
})

test('a widget pushes apps aside, stays on the grid, and an app cannot land on a widget', () => {
  const items = [widget('w', 3, 2), ...apps(4)]
  const start = resolvePlacements(items, { w: { p: 0, c: 0, r: 0 }, app0: { p: 0, c: 0, r: 3 }, app1: { p: 0, c: 1, r: 3 }, app2: { p: 0, c: 4, r: 4 }, app3: { p: 0, c: 4, r: 0 } }, grid)
  const moved = movePlacement(start, 'w', { p: 0, c: 4, r: 3 }, grid)
  assert.deepEqual(at(moved.w), [0, 2, 3])
  assertNoOverlap(moved)
  assert.equal(Object.keys(moved).length, 5)
  assert.equal(movePlacement(start, 'app0', { p: 0, c: 1, r: 1 }, grid), null)
})

test('a full page refuses a bigger widget instead of losing apps', () => {
  const items = [widget('w', 1, 1), ...apps(24)]
  const start = resolvePlacements(items, {}, grid)
  assert.equal(resizePlacement(start, 'w', { w: 2, h: 1 }, grid), null)
  const roomy = resolvePlacements(items.slice(0, 5), {}, grid)
  const bigger = resizePlacement(roomy, 'w', { w: 9, h: 2 }, grid)
  assert.deepEqual([bigger.w.w, bigger.w.h], [5, 2])
  assertNoOverlap(bigger)
})

test('locked apps keep their place while they are not shown', () => {
  const layout = { locked: { p: 0, c: 2, r: 2 }, removed: { p: 0, c: 1, r: 1 } }
  assert.deepEqual(toStoredLayout({ app0: { p: 0, c: 0, r: 0, w: 1, h: 1 } }, layout, ['locked']), {
    locked: { p: 0, c: 2, r: 2 }, app0: { p: 0, c: 0, r: 0 },
  })
})

test('a finger position maps to the right cell, also when the screen is zoomed', () => {
  for (const scale of [1, 0.8, 1.3]) {
    const rect = { left: 10 * scale, top: 100 * scale, width: 380 * scale }
    const pitchX = (380 - 16 + 16) / 5
    const hit = cellAtPoint((10 + 8 + pitchX * 3 + (pitchX - 16) / 2) * scale, (100 + 89 * 2 + 34) * scale, rect, { columns: 5, rowCount: 5, rowHeight: 69, scale })
    assert.deepEqual([hit.c, hit.r, hit.centered], [3, 2, true])
  }
  assert.deepEqual(cellAtPoint(-50, -50, { left: 0, top: 0, width: 380 }, { columns: 5, rowCount: 5, rowHeight: 69 }).centered, false)
})

test('an arranged Home uses the whole screen but never fewer rows than chosen', () => {
  assert.equal(rowsThatFit(771, 69, 5), 8)
  assert.equal(rowsThatFit(300, 69, 5), 5)
  assert.equal(rowsThatFit(0, 69, 5), 5)
})

test('a widget gets a size close to what its app asks for', () => {
  const home = { width: 380, columns: 5, rows: 8, rowHeight: 69 }
  assert.deepEqual(widgetSpan({ minWidth: 40, minHeight: 40 }, home), { w: 1, h: 1 })
  assert.deepEqual(widgetSpan({ minWidth: 250, minHeight: 110 }, home), { w: 4, h: 2 })
  assert.deepEqual(widgetSpan({ minWidth: 2000, minHeight: 2000 }, home), { w: 5, h: 8 })
  assert.deepEqual(widgetSpan({}, home), { w: 1, h: 1 })
})
