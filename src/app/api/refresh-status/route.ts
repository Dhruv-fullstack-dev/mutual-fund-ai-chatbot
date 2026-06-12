import { getQdrantService } from '@/lib/api/services'
import { apiError, jsonResponse } from '@/lib/api/errors'
import { logger } from '@/lib/logger'
import { QDRANT_COLLECTION } from '@/lib/types/embedding'

export async function GET(): Promise<Response> {
  try {
    const qdrant = getQdrantService()
    const exists = await qdrant.collectionExists()

    if (!exists) {
      return jsonResponse({
        collection: QDRANT_COLLECTION,
        status: 'not_found',
        vectors_count: 0,
        points_count: 0,
        message: 'Collection does not exist. Run the embedding pipeline to populate the index.',
        timestamp: new Date().toISOString(),
      })
    }

    const info = await qdrant.getCollectionInfo()
    logger.info('api/refresh-status: collection info retrieved', {
      points: info.points_count,
      vectors: info.vectors_count,
      status: info.status,
    })

    return jsonResponse({
      collection: info.name,
      status: info.status,
      vectors_count: info.vectors_count,
      points_count: info.points_count,
      timestamp: new Date().toISOString(),
    })
  } catch (err) {
    const error = err instanceof Error ? err : new Error(String(err))
    logger.error('api/refresh-status: qdrant error', { error: error.message })
    return apiError(503, 'SERVICE_UNAVAILABLE', 'Unable to reach the vector store.')
  }
}
