import { getQdrantService } from '@/lib/api/services'
import { getCircuitStatus } from '@/lib/api/circuits'
import { jsonResponse } from '@/lib/api/errors'
import { logger } from '@/lib/logger'
import { DEFAULT_GEMINI_MODEL } from '@/lib/types/generation'
import { QDRANT_COLLECTION } from '@/lib/types/embedding'
import { getEnvErrors } from '@/lib/env'
import { metricsCollector } from '@/lib/observability/metrics'

type ServiceStatus = 'ok' | 'error' | 'not_configured'
type OverallStatus = 'ok' | 'degraded'

export async function GET(): Promise<Response> {
  const geminiConfigured = Boolean(process.env.GEMINI_API_KEY)

  let qdrantStatus: ServiceStatus = 'ok'
  let qdrantDetail: Record<string, unknown> = {}

  try {
    const qdrant = getQdrantService()
    const exists = await qdrant.collectionExists()
    qdrantDetail = { collection: QDRANT_COLLECTION, collection_exists: exists }
  } catch (err) {
    const error = err instanceof Error ? err : new Error(String(err))
    logger.error('api/health: qdrant check failed', { error: error.message })
    qdrantStatus = 'error'
    qdrantDetail = { error: 'Connection failed' }
  }

  const geminiStatus: ServiceStatus = geminiConfigured ? 'ok' : 'not_configured'

  const overall: OverallStatus =
    qdrantStatus === 'error'
      ? 'degraded'
      : geminiStatus === 'not_configured'
        ? 'degraded'
        : 'ok'

  logger.info('api/health: check complete', { status: overall, qdrant: qdrantStatus, gemini: geminiStatus })

  return jsonResponse({
    status: overall,
    services: {
      qdrant: { status: qdrantStatus, ...qdrantDetail },
      gemini: {
        status: geminiStatus,
        model: DEFAULT_GEMINI_MODEL,
      },
    },
    config: {
      errors: getEnvErrors(),
    },
    metrics: metricsCollector.getSummary('/api/chat'),
    circuits: getCircuitStatus(),
    version: process.env.npm_package_version ?? '0.1.0',
    timestamp: new Date().toISOString(),
  })
}
