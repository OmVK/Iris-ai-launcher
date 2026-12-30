import test from 'node:test'
import assert from 'node:assert/strict'
import { boxesOverlap, clampBox, coveredCells, defaultWidgetSize, layoutWidgets, resizeBox, settleBox, snapBox, widgetCells, withCellBoxes } from '../src/utils/freeLayout.js'

const area = { width: 380, height: 700, pages: 1 }
const box = (x, y, w, h, p = 0) => ({ p, x, y, w, h })

test('a widget starts at the size a normal phone gives it', () => {
  assert.deepEqual(widgetCells({ minWidth: 250, minHeight: 110 }), { w: 4, h: 2 })
  assert.deepEqual(widgetCells({ minWidth: 40, minHeight: 40, cellWidth: 2, cellHeight: 2 }), { w: 2, h: 2 })
  assert.deepEqual(defaultWidgetSize({ minWidth: 250, minHeight: 110 }, 380), { w: 380, h: 220 })
  assert.deepEqual(defaultWidgetSize({ minWidth: 40, minHeight: 40, cellWidth: 2, cellHeight: 1 }, 380), { w: 182, h: 102 })
  assert.equal(defaultWidgetSize({ minWidth: 2000 }, 380).w, 380)
})

test('widgets keep any position and size, down to the pixel', () => {
  const placed = layoutWidgets([{ id: 'a', box: box(13.5, 77.25, 201, 133) }], area)
  assert.deepEqual(placed.a, box(13.5, 77.25, 201, 133))
})

test('new widgets avoid each other and apps, and damaged ones still get a place', () => {
  const apps = [box(0, 300, 380, 100)]
  const placed = layoutWidgets([{ id: 'a', size: { w: 182, h: 220 } }, { id: 'b', size: { w: 182, h: 220 } }, { id: 'c', size: { w: 380, h: 200 } }, { id: 'd', box: { x: NaN } }], area, apps)
  const all = Object.values(placed)
  assert.equal(all.length, 4)
  all.forEach((a, i) => all.slice(i + 1).forEach(b => assert.ok(!boxesOverlap(a, b))))
  assert.ok(!boxesOverlap(placed.a, apps[0]) && !boxesOverlap(placed.c, apps[0]))
  assert.equal(placed.b.y, 0)
})

test('the Widgets page grows downwards for any number of widgets', () => {
  const many = Array.from({ length: 20 }, (_, i) => ({ id: `w${i}`, size: { w: 380, h: 400 } }))
  const placed = Object.values(layoutWidgets(many, { ...area, height: Infinity }))
  assert.equal(new Set(placed.map(b => b.y)).size, 20)
  assert.ok(placed.every(b => Number.isFinite(b.y)))
})

test('a widget dropped on another moves just beside it, or is refused when the page is full', () => {
  const other = box(0, 0, 380, 300)
  const beside = settleBox(box(20, 200, 200, 150), [other], area)
  assert.deepEqual([beside.x, beside.y], [20, 308])
  assert.equal(settleBox(box(0, 100, 380, 500), [other], area), null)
})

test('edges snap gently and widgets never leave the screen', () => {
  assert.equal(snapBox(box(4, 200, 200, 100), [], area).x, 0)
  assert.equal(snapBox(box(30, 200, 200, 100), [], area).x, 30)
  assert.deepEqual(clampBox(box(-50, 900, 900, 100, 4), area), box(0, 600, 380, 100))
})

test('dragging an edge changes only that side and stops at the screen and at other widgets', () => {
  const from = box(100, 100, 150, 100)
  assert.deepEqual(resizeBox(from, 'e', 33, 80, area, []), box(100, 100, 183, 100))
  assert.deepEqual(resizeBox(from, 'nw', -20, -30, area, []), box(80, 70, 170, 130))
  assert.deepEqual(resizeBox(from, 'se', 999, 999, area, []), box(100, 100, 280, 600))
  assert.equal(resizeBox(from, 'w', 999, 0, area, []).w, 48)
  assert.deepEqual(resizeBox(from, 'e', 90, 0, area, [box(280, 100, 90, 90)]), box(100, 100, 180, 100))
  assert.deepEqual(resizeBox(from, 'se', 90, 90, area, [box(280, 230, 90, 90)]), box(100, 100, 240, 100))
})

test('only cells under a widget are closed for apps', () => {
  const cells = coveredCells([box(0, 0, 150, 69)], { width: 380, columns: 5, rows: 8, rowHeight: 69 })
  assert.deepEqual(cells.map(c => [c.c, c.r]), [[0, 0], [1, 0]])
})

test('widgets from 1.1.1 keep their place and full-width ones now reach both screen edges', () => {
  const grid = { width: 380, left: 16, columns: 5, rowHeight: 69 }
  const [small, full, done] = withCellBoxes([{ id: 'a', box: box(40, 10, 200, 100) }, { id: 'b', box: box(0, 200, 380, 100) }, { id: 'c', wide: true, box: box(5, 5, 100, 100) }], null, grid)
  assert.deepEqual(small.box, box(56, 10, 200, 100))
  assert.deepEqual(full.box, box(0, 200, 412, 100))
  assert.equal(done.box.x, 5)
  assert.equal(layoutWidgets([{ id: 'm', size: { w: 9999, h: 100 } }], { ...area, width: 412 }).m.w, 412)
})

test('widgets placed with 1.1.0 stay where they were', () => {
  const [moved, lost] = withCellBoxes([{ id: 'a', w: 2, h: 1 }, { id: 'b', w: 1, h: 1 }], { a: { p: 1, c: 1, r: 2 } }, { width: 380, columns: 5, rowHeight: 69 })
  assert.deepEqual(moved.box, box(84, 178, 136, 69, 1))
  assert.deepEqual(lost.size, { w: 60, h: 69 })
})
