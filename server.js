import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'

const routes = new Map([
  ['/', ['web/index.html', 'text/html']],
  ['/app.js', ['web/app.js', 'text/javascript']],
  ['/style.css', ['web/style.css', 'text/css']],
  ['/src/proof.js', ['src/proof.js', 'text/javascript']]
])

const server = createServer(async (request, response) => {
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
