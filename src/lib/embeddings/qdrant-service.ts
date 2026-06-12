import { QdrantClient } from '@qdrant/js-client-rest'
import { logger } from '../logger'
import {
  QDRANT_COLLECTION,
  EMBEDDING_DIMENSIONS,
  type FundChunk,
  type SearchOptions,
  type SearchResult,
  type QdrantPointPayload,
  type CollectionInfo,
} from '../types/embedding'

const INDEXED_PAYLOAD_FIELDS = [
  'fund_name',
  'amc_name',
  'source_name',
  'section_type',
  'category',
] as const

export class QdrantService {
  private readonly client: QdrantClient
  readonly collectionName: string

  constructor(
    url: string,
    options: { apiKey?: string; collectionName?: string } = {},
  ) {
    this.client = new QdrantClient({
      url,
      ...(options.apiKey ? { apiKey: options.apiKey } : {}),
    })
    this.collectionName = options.collectionName ?? QDRANT_COLLECTION
  }

  async collectionExists(): Promise<boolean> {
    try {
      const { collections } = await this.client.getCollections()
      return collections.some(c => c.name === this.collectionName)
    } catch {
      return false
    }
  }

  async ensureCollection(): Promise<void> {
    if (await this.collectionExists()) {
      logger.debug('Collection already exists', { collection: this.collectionName })
      return
    }

    await this.client.createCollection(this.collectionName, {
      vectors: { size: EMBEDDING_DIMENSIONS, distance: 'Cosine' },
    })

    logger.info('Collection created', {
      collection: this.collectionName,
      dimensions: EMBEDDING_DIMENSIONS,
      distance: 'Cosine',
    })

    for (const field of INDEXED_PAYLOAD_FIELDS) {
      await this.createPayloadIndex(field)
    }
  }

  async deleteCollection(): Promise<void> {
    if (!(await this.collectionExists())) return
    await this.client.deleteCollection(this.collectionName)
    logger.info('Collection deleted', { collection: this.collectionName })
  }

  async createPayloadIndex(fieldName: string): Promise<void> {
    await this.client.createPayloadIndex(this.collectionName, {
      field_name: fieldName,
      field_schema: 'keyword',
    })
    logger.debug('Payload index created', { collection: this.collectionName, field: fieldName })
  }

  async upsertPoints(chunks: FundChunk[], vectors: number[][]): Promise<void> {
    if (chunks.length === 0) return

    const points = chunks.map((chunk, i) => ({
      id: chunkIdToUuid(chunk.chunk_id),
      vector: vectors[i],
      payload: buildPayload(chunk) as unknown as Record<string, unknown>,
    }))

    await this.client.upsert(this.collectionName, { points, wait: true })

    logger.info('Upserted points', {
      collection: this.collectionName,
      count: points.length,
    })
  }

  async deletePoints(chunkIds: string[]): Promise<void> {
    if (chunkIds.length === 0) return

    await this.client.delete(this.collectionName, {
      points: chunkIds.map(chunkIdToUuid),
      wait: true,
    })

    logger.info('Deleted points', { collection: this.collectionName, count: chunkIds.length })
  }

  async getExistingIds(chunkIds: string[]): Promise<Set<string>> {
    if (chunkIds.length === 0) return new Set()

    const uuids = chunkIds.map(chunkIdToUuid)
    const results = await this.client.retrieve(this.collectionName, {
      ids: uuids,
      with_payload: false,
      with_vector: false,
    })

    const existingUuids = new Set(results.map(r => String(r.id)))
    return new Set(
      chunkIds.filter(id => existingUuids.has(chunkIdToUuid(id))),
    )
  }

  async search(queryVector: number[], options: SearchOptions = {}): Promise<SearchResult[]> {
    const { limit = 10, scoreThreshold = 0, filter } = options

    const qdrantFilter = buildFilter(filter)

    const results = await this.client.search(this.collectionName, {
      vector: queryVector,
      limit,
      score_threshold: scoreThreshold,
      with_payload: true,
      ...(qdrantFilter ? { filter: qdrantFilter } : {}),
    })

    return results.map(r => ({
      chunk_id: uuidToChunkId(String(r.id)),
      score: r.score,
      payload: r.payload as unknown as QdrantPointPayload,
    }))
  }

  async getCollectionInfo(): Promise<CollectionInfo> {
    const info = await this.client.getCollection(this.collectionName)
    return {
      name: this.collectionName,
      vectors_count: info.indexed_vectors_count ?? 0,
      points_count: info.points_count ?? 0,
      status: info.status,
    }
  }

  async reindex(): Promise<void> {
    logger.info('Starting reindex — deleting and recreating collection', {
      collection: this.collectionName,
    })
    await this.deleteCollection()
    await this.ensureCollection()
  }
}

function buildPayload(chunk: FundChunk): QdrantPointPayload {
  return {
    fund_name: chunk.fund_name,
    amc_name: chunk.amc_name,
    category: chunk.category,
    source_name: chunk.source_name,
    source_url: chunk.source_url,
    source_priority: chunk.source_priority,
    section_type: chunk.section_type,
    section_name: chunk.section_heading,     // human-readable label for Phase 3 display
    section_heading: chunk.section_heading,
    scrape_date: chunk.scrape_date,
    last_scraped_date: chunk.scrape_date,    // canonical field name alias
    char_count: chunk.char_count,
    content: chunk.content,
    structured_data: chunk.structured_data,
  }
}

function buildFilter(
  filter?: SearchOptions['filter'],
): Record<string, unknown> | null {
  if (!filter || Object.keys(filter).length === 0) return null

  const must = Object.entries(filter)
    .filter(([, v]) => v !== undefined)
    .map(([key, value]) => ({
      key,
      match: { value },
    }))

  return must.length > 0 ? { must } : null
}

// Qdrant requires UUID format for string IDs — derive a deterministic UUID from chunk_id
function chunkIdToUuid(chunkId: string): string {
  // chunk_id is a 64-char hex SHA-256; format the first 32 chars as UUID v4
  const hex = chunkId.padEnd(32, '0').slice(0, 32)
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20, 32)}`
}

function uuidToChunkId(uuid: string): string {
  return uuid.replace(/-/g, '')
}
