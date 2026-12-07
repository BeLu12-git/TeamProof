import { existsSync, readFileSync, appendFileSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { randomUUID } from 'node:crypto'
import { validBrief, manualLayouts } from './studio.js'
import { requestLayouts } from './studio-model.js'

function cleanRequest(input) {
  const { orderId, brief, layers } = input
  if (
    typeof orderId !== 'string' ||
    !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(orderId) ||
    !validBrief(brief) ||
    !Array.isArray(layers) ||
    !layers.length ||
    layers.length > 250
  )
    throw Error('输入无效')
  const geometry = layers.map(({ x, y, size }) => {
    if (
      ![x, y, size].every(Number.isFinite) ||
      x < 0 ||
      x > 600 ||
      y < 0 ||
      y > 550 ||
      size < 1 ||
      size > 600
    )
      throw Error('坐标无效')
    return { x, y, size }
  })
  const zone = brief.zone
  return {
    orderId,
    modelInput: {
      layers: geometry,
      brief: {
        direction: brief.direction,
        gap: brief.gap,
        zone: zone && { x: zone.x, y: zone.y, width: zone.width, height: zone.height },
      },
    },
  }
}

export async function studioCandidates(req, res) {
  function send(code, data) {
    res
      .writeHead(code, {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store',
      })
      .end(JSON.stringify(data))
  }
  // 本地服务可消耗模型额度，只接受本地来源的 JSON 请求。
  const host = req.headers.host || ''
  if (
    !/^(?:localhost|127\.0\.0\.1)(?::\d+)?$/.test(host) ||
    (req.headers.origin && req.headers.origin !== 'http://' + host) ||
    req.headers['sec-fetch-site'] === 'cross-site'
  )
    return send(403, { error: '只允许本地请求' })
  if (req.method !== 'POST') return send(405, { error: '请使用 POST' })
  if (req.headers['content-type']?.split(';')[0] !== 'application/json')
    return send(415, { error: '请使用 JSON' })
  let input
  try {
    const chunks = []
    let size = 0
    for await (const chunk of req) {
      size += chunk.length
      if (size > 32768) return send(413, { error: '请求过大' })
      chunks.push(chunk)
    }
    input = cleanRequest(JSON.parse(Buffer.concat(chunks)))
  } catch {
    return send(400, { error: '项目、图层或禁放区参数无效' })
  }
  const config = {
    url: process.env.TEAMPROOF_MODEL_URL,
    model: process.env.TEAMPROOF_MODEL_NAME,
    key: process.env.TEAMPROOF_MODEL_KEY,
  }
  if (!config.url || !config.model || !config.key)
    return send(200, await requestLayouts(input.modelInput, config))
  try {
    const dir = process.env.TEAMPROOF_USAGE_DIR || '.teamproof/usage'
    mkdirSync(dir, { recursive: true })
    const file = join(dir, input.orderId + '.jsonl')
    const log = (event) =>
      appendFileSync(file, JSON.stringify({ time: new Date().toISOString(), ...event }) + '\n', {
        mode: 0o600,
      })
    const previous = existsSync(file)
      ? readFileSync(file, 'utf8')
          .trim()
          .split('\n')
          .filter(Boolean)
          .map((line) => JSON.parse(line))
      : []
    if (previous.filter((e) => e.event === 'request').length >= 10) {
      return send(200, {
        source: 'manual',
        layouts: manualLayouts,
        usage: null,
        reason: '本项目已达 10 次模型调用上限，请手选模板',
      })
    }
    const requestId = randomUUID()
    log({ event: 'request', requestId, model: config.model })
    const result = await requestLayouts(input.modelInput, config)
    log({
      event: 'result',
      requestId,
      source: result.source,
      reason: result.reason,
      usage: result.usage,
    })
    send(200, result)
  } catch {
    send(503, { error: '模型用量记录不可用，请手选模板' })
  }
}
