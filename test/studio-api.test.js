import test from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { once } from 'node:events'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { randomUUID } from 'node:crypto'
import { studioCandidates } from '../src/studio-api.js'
import { manualLayouts } from '../src/studio.js'

test('经 HTTP 调用模型，按项目持久记录用量；达到上限后仍可选稿', async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'teamproof-model-'))
  t.after(() => rm(dir, { recursive: true, force: true }))
  async function serve(handler) {
    const server = createServer(handler).listen(0, '127.0.0.1')
    await once(server, 'listening')
    t.after(() => new Promise((resolve) => server.close(resolve)))
    return 'http://127.0.0.1:' + server.address().port
  }
  let calls = 0
  let providerBody
  const url = await serve(async (req, res) => {
    calls++
    const chunks = []
    for await (const chunk of req) chunks.push(chunk)
    providerBody = JSON.parse(Buffer.concat(chunks))
    res.setHeader('Content-Type', 'application/json')
    res.end(
      JSON.stringify({
        usage: { total_tokens: 31 },
        choices: [{ message: { content: JSON.stringify({ layouts: manualLayouts }) } }],
      }),
    )
  })
  for (const [key, value] of Object.entries({
    TEAMPROOF_MODEL_URL: url,
    TEAMPROOF_MODEL_KEY: 'fixture',
    TEAMPROOF_MODEL_NAME: 'fixture',
    TEAMPROOF_USAGE_DIR: dir,
  })) {
    const previous = process.env[key]
    process.env[key] = value
    t.after(() => {
      if (previous === undefined) delete process.env[key]
      else process.env[key] = previous
    })
  }
  const endpoint = await serve(studioCandidates)
  const orderId = randomUUID()
  function request(id) {
    return fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        orderId: id,
        brief: { direction: 'up', gap: 30, zone: null },
        layers: [{ x: 200, y: 300, size: 30, text: 'private nickname' }],
      }),
    }).then((r) => r.json())
  }
  const results = await Promise.all(Array.from({ length: 11 }, () => request(orderId)))
  assert.equal(calls, 10)
  assert.equal(results.filter((r) => r.source === 'manual').length, 1)
  assert.equal(JSON.stringify(providerBody).includes('private nickname'), false)
  const rows = (await readFile(join(dir, orderId + '.jsonl'), 'utf8'))
    .trim()
    .split('\n')
    .map((l) => JSON.parse(l))
  assert.equal(rows.filter((r) => r.event === 'request').length, 10)
  assert.equal(rows.filter((r) => r.event === 'result' && r.usage.total_tokens === 31).length, 10)
  assert.equal((await request(randomUUID())).source, 'model')
})
