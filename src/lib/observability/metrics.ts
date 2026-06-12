export interface RequestRecord {
  timestamp: number
  route: string
  latencyMs: number
  statusCode: number
  queryType?: string
  errorCode?: string
}

export interface MetricsSummary {
  totalRequests: number
  successCount: number
  errorCount: number
  successRate: number
  avgLatencyMs: number
  p95LatencyMs: number
  p99LatencyMs: number
  requestsLastMinute: number
  errorsByCode: Record<string, number>
}

class MetricsCollector {
  private records: RequestRecord[] = []
  private readonly maxRecords = 1000
  private readonly windowMs = 60_000

  record(r: RequestRecord): void {
    if (this.records.length >= this.maxRecords) {
      this.records.shift()
    }
    this.records.push(r)
  }

  getSummary(route?: string): MetricsSummary {
    const relevant = route ? this.records.filter((r) => r.route === route) : this.records

    const now = Date.now()
    const lastMinute = relevant.filter((r) => now - r.timestamp < this.windowMs)

    const latencies = relevant.map((r) => r.latencyMs).sort((a, b) => a - b)
    const successCount = relevant.filter((r) => r.statusCode < 400).length
    const errorCount = relevant.length - successCount

    const errorsByCode: Record<string, number> = {}
    for (const r of relevant) {
      if (r.errorCode) {
        errorsByCode[r.errorCode] = (errorsByCode[r.errorCode] ?? 0) + 1
      }
    }

    const percentile = (p: number): number => {
      if (latencies.length === 0) return 0
      const idx = Math.ceil(latencies.length * (p / 100)) - 1
      return latencies[Math.max(0, idx)] ?? 0
    }

    return {
      totalRequests: relevant.length,
      successCount,
      errorCount,
      successRate: relevant.length > 0 ? successCount / relevant.length : 1,
      avgLatencyMs:
        latencies.length > 0 ? latencies.reduce((a, b) => a + b, 0) / latencies.length : 0,
      p95LatencyMs: percentile(95),
      p99LatencyMs: percentile(99),
      requestsLastMinute: lastMinute.length,
      errorsByCode,
    }
  }

  reset(): void {
    this.records = []
  }
}

export const metricsCollector = new MetricsCollector()
