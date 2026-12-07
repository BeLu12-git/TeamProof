import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { studioCandidates } from './src/studio-api.js'

const routes = new Map([
  ['/', ['web/index.html', 'text/html']],
  ['/studio', ['web/studio.html', 'text/html']],
  ['/studio.css', ['web/studio.css', 'text/css']],
  ['/studio-app.js', ['web/studio-app.js', 'text/javascript']],
  ['/studio-render.js', ['web/studio-render.js', 'text/javascript']],
  ['/preflight-panel.js', ['web/preflight-panel.js', 'text/javascript']],
  ['/inspect-print.js', ['web/inspect-print.js', 'text/javascript']],
  ['/src/preflight.js', ['src/preflight.js', 'text/javascript']],
  ['/examples/preflight.csv', ['examples/preflight.csv', 'text/csv']],
  ['/src/studio.js', ['src/studio.js', 'text/javascript']],
  ['/app.js', ['web/app.js', 'text/javascript']],
  ['/style.css', ['web/style.css', 'text/css']],
  ['/src/proof.js', ['src/proof.js', 'text/javascript']]
])

const server = createServer(async (request, response) => {
  if (request.url.split('?')[0] === '/api/studio/candidates') return studioCandidates(request, response)
  const asset = routes.get(request.url.split('?')[0])
  if (!asset || request.method !== 'GET') {
    response.writeHead(404).end()
    return
  }
  try {
    const body = await readFile(new URL(asset[0], import.meta.url))
    response.writeHead(200, { 'Content-Type': asset[1] + '; charset=utf-8' }).end(body)
  } catch {
    response.writeHead(500).end()
  }
})
server.listen(Number(process.env.PORT ?? 3000), '127.0.0.1', () => {
  console.log('队样已启动 http://127.0.0.1:' + server.address().port)
})
