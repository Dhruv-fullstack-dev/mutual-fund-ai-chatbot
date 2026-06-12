import { getQdrantService } from '@/lib/api/services'
import { jsonResponse } from '@/lib/api/errors'
import { logger } from '@/lib/logger'
import { QDRANT_COLLECTION, EMBEDDING_MODEL, EMBEDDING_DIMENSIONS } from '@/lib/types/embedding'
import { DEFAULT_GEMINI_MODEL } from '@/lib/types/generation'

const KNOWN_SOURCES = ['value_research', 'morningstar'] as const

export async function GET(): Promise<Response> {
  let collectionInfo: {
    points_count: number
    vectors_count: number
    status: string
  } = { points_count: 0, vectors_count: 0, status: 'unknown' }

  let collectionExists = false

  try {
    const qdrant = getQdrantService()
    collectionExists = await qdrant.collectionExists()
    if (collectionExists) {
      const info = await qdrant.getCollectionInfo()
      collectionInfo = {
        points_count: info.points_count,
        vectors_count: info.vectors_count,
        status: info.status,
      }
    }
    logger.info('api/metadata: collection info retrieved', collectionInfo)
  } catch (err) {
    const error = err instanceof Error ? err : new Error(String(err))
    logger.error('api/metadata: qdrant error', { error: error.message })
  }

  return jsonResponse({
    collection: QDRANT_COLLECTION,
    collection_exists: collectionExists,
    points_count: collectionInfo.points_count,
    vectors_count: collectionInfo.vectors_count,
    collection_status: collectionInfo.status,
    model: {
      embedding: EMBEDDING_MODEL,
      generation: DEFAULT_GEMINI_MODEL,
      embedding_dimensions: EMBEDDING_DIMENSIONS,
    },
    sources: KNOWN_SOURCES,
    timestamp: new Date().toISOString(),
  })
}
