import test from 'node:test'
import assert from 'node:assert/strict'
import { inspectArc, readRoster, rosterFindings, inspectInk } from '../src/preflight.js'

const points = [
  { x: 100, y: 100 },
  { x: 140, y: 100 },
  { x: 140, y: 140 },
]
const letters = points.map((p, i) => ({
  ...p,
  kind: 'text',
  id: 'abc'[i],
  text: 'ABC'[i],
  angle: [0, 45, 90][i],
}))
const arc = { ids: letters.map((e) => e.id), points, expected: 'ABC', offset: 0 }
test('用局部切线检查弯曲文字；按弧长发现反序、重字和旋转错误', () => {
  assert.deepEqual(inspectArc(letters, arc), [])
  const wrong = letters.map((e, i) => ({ ...e, text: 'CBA'[i] }))
  assert.deepEqual(
    inspectArc(wrong, arc).map((x) => x.id),
    ['a', 'c'],
  )
  const duplicate = letters.map((e, i) => ({ ...e, text: 'ABB'[i] }))
  assert.match(inspectArc(duplicate, arc)[0].actual, /ABB/)
  assert.match(inspectArc(letters, { ...arc, expected: 'ABCD' })[0].actual, /缺少字层/)
  assert.ok(
    inspectArc(
      letters.map((e) => ({ ...e, angle: 0 })),
      arc,
    ).some((x) => x.rule === 'angle' && x.id === 'c'),
  )
})

test('逐像素按图层顺序判遮挡；空洞不遮挡，印区用墨迹界限', () => {
  const mask = (id, x, y, w, h, ink) => ({ id, x, y, w, h, alpha: Uint8Array.from(ink) })
  const a = mask('letter', 4, 4, 1, 1, [255]),
    b = mask('badge', 3, 3, 3, 3, [255, 255, 255, 255, 0, 255, 255, 255, 255])
  const rect = { x: 3, y: 3, width: 3, height: 3 }
  assert.deepEqual(inspectInk([a, b], rect), [])
  b.alpha[4] = 255
  const [hit] = inspectInk([a, b], rect)
  assert.equal(hit.id, 'letter')
  assert.equal(hit.above, 'badge')
  assert.ok(
    inspectInk([a, b], { ...rect, width: 2 }).some((i) => i.rule === 'bounds' && i.id === 'badge'),
  )
})

test('12 行 CSV 同时定位重号、缺项和逐件印字不一致；保留零和 CSV 引号', () => {
  const csv = [
    'id,nickname,number,printedNumber',
    ...Array.from({ length: 12 }, (_, i) =>
      [
        i + 1,
        i === 2 ? '' : i === 3 ? '"D, D"' : 'M' + i,
        i === 0 ? '07' : i === 1 ? '7' : i + 20,
        i === 4 ? '99' : i === 0 ? '07' : i === 1 ? '7' : i + 20,
      ].join(','),
    ),
  ].join('\r\n')
  const rows = readRoster(csv)
  assert.equal(rows.length, 12)
  assert.equal(rows[0].number, '07')
  assert.equal(rows[3].nickname, 'D, D')
  const issues = rosterFindings(rows)
  assert.deepEqual(
    issues.map((i) => i.member),
    ['1', '2', '3', '5'],
  )
  assert.equal(issues.at(-1).rule, 'mismatch')
  assert.throws(() => readRoster('id,nickname,number\na,A,01\na,B,02'))
})
