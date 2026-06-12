#!/usr/bin/env npx tsx
export {}

/**
 * Simple load test for the /api/chat endpoint.
 *
 * Usage:
 *   DEPLOYMENT_URL=https://your-app.vercel.app npx tsx scripts/load-test.ts
 *
 * Environment variables:
 *   DEPLOYMENT_URL         — base URL of the deployment (default: http://localhost:3000)
 *   LOAD_TEST_REQUESTS     — total number of requests to send (default: 20)
 *   LOAD_TEST_CONCURRENCY  — concurrent requests per batch (default: 5)
 *   LOAD_TEST_QUERY        — query to send (default: a mutual fund question)
 */

const BASE_URL = (process.env.DEPLOYMENT_URL ?? 'http://localhost:3000').replace(/\/$/, '')
const TOTAL_REQUESTS = parseInt(process.env.LOAD_TEST_REQUESTS ?? '20', 10)
const CONCURRENCY = parseInt(process.env.LOAD_TEST_CONCURRENCY ?? '5', 10)
const QUERY =
  process.env.LOAD_TEST_QUERY ?? 'What is the expense ratio of SBI Bluechip Fund?'

interface RequestResult {
  index: number
  statusCode: number
  latencyMs: number
  traceId: string | null
  error?: string
}

async function sendRequest(index: number): Promise<RequestResult> {
  const start = Date.now()
  try {
    const res = await fetch(`${BASE_URL}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ query: QUERY }),
    })
    return {
      index,
      statusCode: res.status,
      latencyMs: Date.now() - start,
      traceId: res.headers.get('x-trace-id'),
    }
  } catch (err) {
    return {
      index,
      statusCode: 0,
      latencyMs: Date.now() - start,
      traceId: null,
      error: err instanceof Error ? err.message : String(err),
    }
  }
}

async function runBatch(indices: number[]): Promise<RequestResult[]> {
  return Promise.all(indices.map(sendRequest))
}

function percentile(sorted: number[], p: number): number {
  if (sorted.length === 0) return 0
  const idx = Math.ceil(sorted.length * (p / 100)) - 1
  return sorted[Math.max(0, idx)] ?? 0
}

async function main(): Promise<void> {
  console.log('=== Mutual Fund AI Chatbot — Load Test ===')
  console.log(`Target:      ${BASE_URL}/api/chat`)
  console.log(`Requests:    ${TOTAL_REQUESTS} (${CONCURRENCY} concurrent per batch)`)
  console.log(`Query:       "${QUERY}"`)
  console.log('')

  const allResults: RequestResult[] = []
  const totalStart = Date.now()

  for (let i = 0; i < TOTAL_REQUESTS; i += CONCURRENCY) {
    const batchSize = Math.min(CONCURRENCY, TOTAL_REQUESTS - i)
    const batchIndices = Array.from({ length: batchSize }, (_, j) => i + j + 1)
    const batchStart = Date.now()
    const batchResults = await runBatch(batchIndices)
    allResults.push(...batchResults)

    const ok = batchResults.filter((r) => r.statusCode >= 200 && r.statusCode < 300).length
    const batchMs = Date.now() - batchStart
    console.log(
      `Batch ${String(Math.floor(i / CONCURRENCY) + 1).padStart(2)}: ${ok}/${batchResults.length} OK  ${batchMs}ms`,
    )
  }

  const totalMs = Date.now() - totalStart

  const latencies = allResults.map((r) => r.latencyMs).sort((a, b) => a - b)
  const successCount = allResults.filter((r) => r.statusCode >= 200 && r.statusCode < 300).length
  const errorCount = allResults.length - successCount
  const avgMs = latencies.length > 0 ? latencies.reduce((a, b) => a + b, 0) / latencies.length : 0

  const byStatus: Record<number, number> = {}
  for (const r of allResults) {
    byStatus[r.statusCode] = (byStatus[r.statusCode] ?? 0) + 1
  }

  console.log('')
  console.log('=== Results ===')
  console.log(`Success:     ${successCount}/${allResults.length} (${((successCount / allResults.length) * 100).toFixed(1)}%)`)
  console.log(`Errors:      ${errorCount}`)
  console.log(`Wall time:   ${totalMs}ms`)
  console.log(`Avg latency: ${avgMs.toFixed(0)}ms`)
  console.log(`P95 latency: ${percentile(latencies, 95)}ms`)
  console.log(`P99 latency: ${percentile(latencies, 99)}ms`)
  console.log(`Status breakdown:`, byStatus)

  const sampleTraces = allResults
    .filter((r) => r.traceId)
    .slice(0, 3)
    .map((r) => `#${r.index}=${r.traceId}`)
  if (sampleTraces.length > 0) {
    console.log(`Sample trace IDs: ${sampleTraces.join(', ')}`)
  }

  const errors = allResults.filter((r) => r.error)
  if (errors.length > 0) {
    console.log('')
    console.log('=== Errors ===')
    for (const r of errors) {
      console.log(`  Request #${r.index}: ${r.error}`)
    }
  }

  process.exit(errorCount > 0 ? 1 : 0)
}

main().catch((err: unknown) => {
  console.error('Load test failed:', err instanceof Error ? err.message : err)
  process.exit(1)
})
