import test from 'node:test'
import assert from 'node:assert/strict'
import { template, readProject, buildLayout, checkBoxes, manualLayouts } from '../src/studio.js'
import { requestLayouts } from '../src/studio-model.js'

const brief = { direction: 'up', gap: 28, zone: { x: 200, y: 100, width: 45, height: 25 } }
test('v1 往返保留四视图、旋转、扩展字段与顺序，候选只移动指定字层', () => {
  const project = template()
  project.views.front[0].note = '保留'
  const original = JSON.stringify(project)
  assert.deepEqual(readProject(JSON.parse(original)), project)
  const ids = project.views.front.filter((e) => e.kind === 'text').map((e) => e.id)
  const candidate = buildLayout(project, 'front', ids, brief, manualLayouts[0])
  assert.equal(JSON.stringify(project), original)
  assert.deepEqual(candidate.views.back, project.views.back)
  assert.deepEqual(
    candidate.views.front.map((e) => e.id),
    project.views.front.map((e) => e.id),
  )
  assert.equal(candidate.views.front[0].note, '保留')
  const selected = candidate.views.front.filter((e) => ids.includes(e.id))
  assert.ok(selected[0].y > selected.at(-1).y)
  assert.throws(() => buildLayout(project, 'front', ids, brief, { ...manualLayouts[0], dx: 999 }))
  project.views.right.push(project.views.front[0])
  assert.throws(() => readProject(project))
})

test('同一个预检判断画布边界和禁放区域，并定位图层', () => {
  const boxes = [
    { id: 'a', x: -1, y: 0, width: 10, height: 10 },
    { id: 'b', ...brief.zone },
  ]
  assert.deepEqual(
    checkBoxes(boxes, brief.zone).map((x) => x.id),
    ['a', 'b'],
  )
  assert.deepEqual(checkBoxes([{ id: 'c', x: 300, y: 300, width: 5, height: 5 }], brief.zone), [])
})

test('成功、无配置、非法动作、超时都能拿到可选稿，保留供应商报告的用量', async () => {
  const config = { url: 'http://localhost/model', model: 'fixture', key: 'test', timeoutMs: 15 }
  const usage = { prompt_tokens: 20, completion_tokens: 8 }
  const response = (layouts) =>
    Response.json({ usage, choices: [{ message: { content: JSON.stringify({ layouts }) } }] })
  const input = { brief, layers: [{ x: 260, y: 350, size: 24 }] }
  const ok = await requestLayouts(input, config, async () => response(manualLayouts))
  assert.equal(ok.source, 'model')
  assert.equal(ok.usage.prompt_tokens, 20)
  const bad = await requestLayouts(input, config, async () =>
    response([{ ...manualLayouts[0], dx: 999 }, manualLayouts[1]]),
  )
  assert.equal(bad.source, 'manual')
  assert.equal(bad.usage.completion_tokens, 8)
  const slow = await requestLayouts(
    input,
    config,
    async (_, { signal }) =>
      new Promise((_, reject) => signal.addEventListener('abort', () => reject(signal.reason))),
  )
  assert.equal(slow.source, 'manual')
  const offline = await requestLayouts(input, {}, () => assert.fail())
  assert.deepEqual(offline.layouts, manualLayouts)
})
