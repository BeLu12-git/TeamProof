import { manualLayouts, validLayout } from './studio.js'

export async function requestLayouts(input, config, fetchImpl = fetch) {
  let usage = null
  const manual = (reason) => ({ source: 'manual', reason, usage, layouts: manualLayouts })
  if (!config.url || !config.model || !config.key) return manual('未配置模型，已提供手选模板')
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), config.timeoutMs ?? 8000)
  try {
    const response = await fetchImpl(config.url, {
      method: 'POST',
      redirect: 'error',
      signal: controller.signal,
      headers: { Authorization: 'Bearer ' + config.key, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: config.model,
        max_tokens: 400,
        messages: [
          {
            role: 'system',
            content:
              '为团服选中的文字图层提出 2–3 个有区别的布局。遵守读向、字距和禁放区。坐标单位为 SVG 单位。仅返回 JSON 对象，layouts 数组各项为 {name,dx,dy,bend}。name 为 1–40 字中文名，dx/dy 为相对中心平移，bend 为正弦弧幅，三个数字均在 -40 到 40。禁止其他动作或字段。',
          },
          { role: 'user', content: JSON.stringify(input) },
        ],
      }),
    })
    if (!response.ok) return manual('模型请求失败，已提供手选模板')
    const body = await response.json()
    if (body.usage) {
      usage = {}
      for (const key of ['prompt_tokens', 'completion_tokens', 'total_tokens']) {
        const value = body.usage[key]
        if (Number.isSafeInteger(value) && value >= 0) usage[key] = value
      }
    }
    const { layouts } = JSON.parse(body.choices?.[0]?.message?.content)
    if (
      !Array.isArray(layouts) ||
      layouts.length < 2 ||
      layouts.length > 3 ||
      !layouts.every(validLayout)
    ) {
      return manual('模型返回了无效排版，已提供手选模板')
    }
    return { source: 'model', reason: '模型候选，待人工选择', usage, layouts }
  } catch {
    return manual(
      controller.signal.aborted ? '模型超时，已提供手选模板' : '模型响应无效，已提供手选模板',
    )
  } finally {
    clearTimeout(timer)
  }
}
