import { vi } from 'vitest'
import type { QdrantService } from '@/lib/embeddings/qdrant-service'
import type { CollectionInfo } from '@/lib/types/embedding'

export const DEFAULT_COLLECTION_INFO: CollectionInfo = {
  name: 'mutual_funds',
  vectors_count: 500,
  points_count: 500,
  status: 'green',
}

export function makeQdrantService(overrides: Partial<Record<keyof QdrantService, unknown>> = {}): QdrantService {
  return {
    collectionExists: vi.fn().mockResolvedValue(true),
    search: vi.fn().mockResolvedValue([]),
    upsertPoints: vi.fn().mockResolvedValue(undefined),
    getCollectionInfo: vi.fn().mockResolvedValue(DEFAULT_COLLECTION_INFO),
    deleteCollection: vi.fn().mockResolvedValue(undefined),
    createCollection: vi.fn().mockResolvedValue(undefined),
    ...overrides,
  } as unknown as QdrantService
}
