import http from 'node:http'
import type { BoardStore } from './board-store.js'
import { buildAnalytics } from './analytics.js'

export function startBoardApi(input: { port: number; store: BoardStore; corsOrigin: string }) {
  const server = http.createServer((req, res) => {
    const path = req.url?.split('?')[0] ?? '/'

    if (req.method === 'OPTIONS') {
      writeCors(res, input.corsOrigin)
      res.writeHead(204)
      res.end()
      return
    }

    if (req.method === 'GET' && (path === '/health' || path === '/api/health')) {
      writeJson(res, input.corsOrigin, { ok: true })
      return
    }

    if (req.method === 'GET' && (path === '/api/board' || path === '/board')) {
      writeJson(res, input.corsOrigin, input.store.snapshot())
      return
    }

    if (req.method === 'GET' && (path === '/api/analytics' || path === '/analytics')) {
      writeJson(res, input.corsOrigin, buildAnalytics(input.store))
      return
    }

    writeJson(res, input.corsOrigin, { error: 'Not found' }, 404)
  })

  server.listen(input.port, '0.0.0.0', () => {
    console.log(`[randall-keeper] board API http://0.0.0.0:${input.port}/api/board`)
    console.log(`[randall-keeper] analytics http://0.0.0.0:${input.port}/api/analytics`)
    console.log(`[randall-keeper] health http://0.0.0.0:${input.port}/health`)
  })

  return server
}

function writeCors(res: http.ServerResponse, corsOrigin: string) {
  res.setHeader('Access-Control-Allow-Origin', corsOrigin)
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS')
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type')
}

function writeJson(res: http.ServerResponse, corsOrigin: string, body: unknown, status = 200) {
  writeCors(res, corsOrigin)
  res.setHeader('Cache-Control', 'no-store')
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' })
  res.end(`${JSON.stringify(body)}\n`)
}
