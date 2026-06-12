import { describe, it, expect, beforeEach } from 'vitest'
import { metricsCollector } from '@/lib/observability/metrics'
import type { RequestRecord } from '@/lib/observability/metrics'

function makeRecord(overrides: Partial<RequestRecord> = {}): RequestRecord {
  return {
    timestamp: Date.now(),
    route: '/api/chat',
    latencyMs: 120,
    statusCode: 200,
    ...overrides,
  }
}

beforeEach(() => {
  metricsCollector.reset()
})

// ---------------------------------------------------------------------------
// recording
// ---------------------------------------------------------------------------

describe('MetricsCollector — record()', () => {
  it('starts with zero totalRequests', () => {
    const summary = metricsCollector.getSummary()
    expect(summary.totalRequests).toBe(0)
  })

  it('increments totalRequests after recording', () => {
    metricsCollector.record(makeRecord())
    expect(metricsCollector.getSummary().totalRequests).toBe(1)
  })

  it('counts 200 as a success', () => {
    metricsCollector.record(makeRecord({ statusCode: 200 }))
    expect(metricsCollector.getSummary().successCount).toBe(1)
    expect(metricsCollector.getSummary().errorCount).toBe(0)
  })

  it('counts 500 as an error', () => {
    metricsCollector.record(makeRecord({ statusCode: 500 }))
    expect(metricsCollector.getSummary().errorCount).toBe(1)
    expect(metricsCollector.getSummary().successCount).toBe(0)
  })

  it('counts 429 as an error', () => {
    metricsCollector.record(makeRecord({ statusCode: 429 }))
    expect(metricsCollector.getSummary().errorCount).toBe(1)
  })

  it('counts 503 as an error', () => {
    metricsCollector.record(makeRecord({ statusCode: 503 }))
    expect(metricsCollector.getSummary().errorCount).toBe(1)
  })
})

// ---------------------------------------------------------------------------
// success rate
// ---------------------------------------------------------------------------

describe('MetricsCollector — successRate', () => {
  it('returns 1 when no records exist', () => {
    expect(metricsCollector.getSummary().successRate).toBe(1)
  })

  it('returns 1.0 when all requests succeed', () => {
    metricsCollector.record(makeRecord({ statusCode: 200 }))
    metricsCollector.record(makeRecord({ statusCode: 200 }))
    expect(metricsCollector.getSummary().successRate).toBe(1)
  })

  it('returns 0.5 when half succeed', () => {
    metricsCollector.record(makeRecord({ statusCode: 200 }))
    metricsCollector.record(makeRecord({ statusCode: 500 }))
    expect(metricsCollector.getSummary().successRate).toBe(0.5)
  })
})

// ---------------------------------------------------------------------------
// latency percentiles
// ---------------------------------------------------------------------------

describe('MetricsCollector — latency percentiles', () => {
  it('returns 0 when no records', () => {
    const s = metricsCollector.getSummary()
    expect(s.avgLatencyMs).toBe(0)
    expect(s.p95LatencyMs).toBe(0)
    expect(s.p99LatencyMs).toBe(0)
  })

  it('calculates avgLatencyMs correctly', () => {
    metricsCollector.record(makeRecord({ latencyMs: 100 }))
    metricsCollector.record(makeRecord({ latencyMs: 200 }))
    metricsCollector.record(makeRecord({ latencyMs: 300 }))
    expect(metricsCollector.getSummary().avgLatencyMs).toBe(200)
  })

  it('p95 is greater than or equal to most latencies', () => {
    for (let i = 1; i <= 100; i++) {
      metricsCollector.record(makeRecord({ latencyMs: i }))
    }
    const { p95LatencyMs } = metricsCollector.getSummary()
    expect(p95LatencyMs).toBeGreaterThanOrEqual(95)
  })

  it('p99 >= p95', () => {
    for (let i = 1; i <= 100; i++) {
      metricsCollector.record(makeRecord({ latencyMs: i }))
    }
    const { p95LatencyMs, p99LatencyMs } = metricsCollector.getSummary()
    expect(p99LatencyMs).toBeGreaterThanOrEqual(p95LatencyMs)
  })
})

// ---------------------------------------------------------------------------
// route filtering
// ---------------------------------------------------------------------------

describe('MetricsCollector — route filtering', () => {
  it('filters summary by route', () => {
    metricsCollector.record(makeRecord({ route: '/api/chat', statusCode: 200 }))
    metricsCollector.record(makeRecord({ route: '/api/health', statusCode: 200 }))
    metricsCollector.record(makeRecord({ route: '/api/health', statusCode: 500 }))

    const chatSummary = metricsCollector.getSummary('/api/chat')
    expect(chatSummary.totalRequests).toBe(1)
    expect(chatSummary.successCount).toBe(1)

    const healthSummary = metricsCollector.getSummary('/api/health')
    expect(healthSummary.totalRequests).toBe(2)
    expect(healthSummary.errorCount).toBe(1)
  })

  it('returns no requests for an unrecorded route', () => {
    metricsCollector.record(makeRecord({ route: '/api/chat' }))
    expect(metricsCollector.getSummary('/api/unknown').totalRequests).toBe(0)
  })
})

// ---------------------------------------------------------------------------
// errorsByCode
// ---------------------------------------------------------------------------

describe('MetricsCollector — errorsByCode', () => {
  it('aggregates errors by code', () => {
    metricsCollector.record(makeRecord({ statusCode: 503, errorCode: 'SERVICE_UNAVAILABLE' }))
    metricsCollector.record(makeRecord({ statusCode: 503, errorCode: 'SERVICE_UNAVAILABLE' }))
    metricsCollector.record(makeRecord({ statusCode: 429, errorCode: 'RATE_LIMIT_EXCEEDED' }))

    const { errorsByCode } = metricsCollector.getSummary()
    expect(errorsByCode['SERVICE_UNAVAILABLE']).toBe(2)
    expect(errorsByCode['RATE_LIMIT_EXCEEDED']).toBe(1)
  })

  it('does not include code for records without errorCode', () => {
    metricsCollector.record(makeRecord({ statusCode: 200 }))
    const { errorsByCode } = metricsCollector.getSummary()
    expect(Object.keys(errorsByCode)).toHaveLength(0)
  })
})

// ---------------------------------------------------------------------------
// requestsLastMinute
// ---------------------------------------------------------------------------

describe('MetricsCollector — requestsLastMinute', () => {
  it('counts recent requests within the last 60 seconds', () => {
    metricsCollector.record(makeRecord({ timestamp: Date.now() }))
    metricsCollector.record(makeRecord({ timestamp: Date.now() - 30_000 }))
    expect(metricsCollector.getSummary().requestsLastMinute).toBe(2)
  })

  it('excludes records older than 60 seconds', () => {
    metricsCollector.record(makeRecord({ timestamp: Date.now() - 61_000 }))
    metricsCollector.record(makeRecord({ timestamp: Date.now() }))
    expect(metricsCollector.getSummary().requestsLastMinute).toBe(1)
  })
})

// ---------------------------------------------------------------------------
// maxRecords cap
// ---------------------------------------------------------------------------

describe('MetricsCollector — maxRecords cap', () => {
  it('does not exceed maxRecords when many records are added', () => {
    for (let i = 0; i < 1100; i++) {
      metricsCollector.record(makeRecord())
    }
    // The collector keeps exactly 1000 (maxRecords) — oldest are evicted
    expect(metricsCollector.getSummary().totalRequests).toBe(1000)
  })
})

// ---------------------------------------------------------------------------
// reset
// ---------------------------------------------------------------------------

describe('MetricsCollector — reset()', () => {
  it('clears all records', () => {
    metricsCollector.record(makeRecord())
    metricsCollector.record(makeRecord())
    metricsCollector.reset()
    expect(metricsCollector.getSummary().totalRequests).toBe(0)
  })
})
