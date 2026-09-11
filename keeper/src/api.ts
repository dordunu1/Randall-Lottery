import http from 'node:http'
import type { BoardStore } from './board-store.js'
import {
  buildAnalytics,
  buildHouseSnapshot,
  emptyAnalytics,
  type AnalyticsSnapshot,
} from './analytics.js'

export type LiveStats = {
  lifetimeVolume: number
  housePending: number
  currentDeposited: number
  houseFeesAllTime?: number
  houseWithdrawn?: number
}

export function startBoardApi(input: {
  port: number
  store: BoardStore
  corsOrigin: string
  getLiveStats?: () => Promise<LiveStats>
}) {
  let cachedAnalytics: AnalyticsSnapshot = emptyAnalytics()
  let analyticsAt = 0
  let cachedHouse: ReturnType<typeof buildHouseSnapshot> | null = null
  let houseAt = 0

  async function liveOrDefault(): Promise<LiveStats> {
    if (input.getLiveStats) return input.getLiveStats()
    return {
      lifetimeVolume: 0,
      housePending: 0,
      currentDeposited: input.store.snapshot().pot,
    }
  }

  async function analyticsPayload(): Promise<AnalyticsSnapshot> {
    const now = Date.now()
    if (now - analyticsAt < 2000 && cachedAnalytics.round.id > 0) return cachedAnalytics
    const live = await liveOrDefault()
    cachedAnalytics = buildAnalytics({
      store: input.store,
      lifetimeVolume: live.lifetimeVolume,
      housePending: live.housePending,
      currentDeposited: live.currentDeposited,
      houseFeesAllTime: live.houseFeesAllTime,
      houseWithdrawn: live.houseWithdrawn,
    })
    analyticsAt = now
    return cachedAnalytics
  }

  async function housePayload() {
    const now = Date.now()
    if (now - houseAt < 2000 && cachedHouse) return cachedHouse
    const live = await liveOrDefault()
    cachedHouse = buildHouseSnapshot({
      store: input.store,
      housePending: live.housePending,
      houseFeesAllTime: live.houseFeesAllTime,
      houseWithdrawn: live.houseWithdrawn,
    })
    houseAt = now
    return cachedHouse
  }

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

    if (req.method === 'GET' && (path === '/api/house' || path === '/house')) {
      void housePayload()
        .then((body) => writeJson(res, input.corsOrigin, body))
        .catch((err) => {
          writeJson(
            res,
            input.corsOrigin,
            { error: err instanceof Error ? err.message : 'house failed' },
            500,
          )
        })
      return
    }

    if (req.method === 'GET' && (path === '/api/analytics' || path === '/analytics')) {
      void analyticsPayload()
        .then((body) => writeJson(res, input.corsOrigin, body))
        .catch((err) => {
          writeJson(
            res,
            input.corsOrigin,
            { error: err instanceof Error ? err.message : 'analytics failed' },
            500,
          )
        })
      return
    }

    writeJson(res, input.corsOrigin, { error: 'Not found' }, 404)
  })

  server.listen(input.port, '0.0.0.0', () => {
    console.log(`[randall-keeper] board API http://0.0.0.0:${input.port}/api/board`)
    console.log(`[randall-keeper] house   http://0.0.0.0:${input.port}/api/house`)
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
