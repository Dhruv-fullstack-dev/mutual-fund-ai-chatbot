import { describe, it, expect, vi, beforeEach } from 'vitest'

vi.mock('@qdrant/js-client-rest', () => {
  const mockClient = {
    getCollections: vi.fn(),
    createCollection: vi.fn(),
    deleteCollection: vi.fn(),
    createPayloadIndex: vi.fn(),
    upsert: vi.fn(),
    delete: vi.fn(),
    retrieve: vi.fn(),
    search: vi.fn(),
    getCollection: vi.fn(),
  }
  return {
    QdrantClient: vi.fn().mockImplementation(() => mockClient),
    _mockClient: mockClient,
  }
})

import { QdrantService } from '@/lib/embeddings/qdrant-service'
import * as qdrantModule from '@qdrant/js-client-rest'

const mockClient = (qdrantModule as unknown as { _mockClient: Record<string, ReturnType<typeof vi.fn>> })._mockClient

const FAKE_VECTOR = Array.from({ length: 768 }, () => 0.1)

function makeChunk(overrides = {}) {
  return {
    chunk_id: 'abc123'.padEnd(64, '0'),
    fund_name: 'SBI Bluechip Fund',
    amc_name: 'SBI Mutual Fund',
    category: 'Equity > Large Cap',
    source_name: 'value_research' as const,
    source_url: 'https://www.valueresearchonline.com/funds/100/sbi-bluechip/',
    source_priority: 1,
    section_type: 'fund_overview' as const,
    section_heading: 'Fund Overview',
    scrape_date: '2024-01-15T10:00:00.000Z',
    content: '## SBI Bluechip Fund\n\nNAV: 72.5',
    structured_data: { nav: 72.5 },
    char_count: 35,
    token_estimate: 9,
    ...overrides,
  }
}

beforeEach(() => {
  vi.clearAllMocks()
})

describe('QdrantService.collectionExists', () => {
  it('returns true when collection is present', async () => {
    mockClient.getCollections.mockResolvedValue({ collections: [{ name: 'mutual_funds' }] })
    const svc = new QdrantService('http://localhost:6333')
    expect(await svc.collectionExists()).toBe(true)
  })

  it('returns false when collection is absent', async () => {
    mockClient.getCollections.mockResolvedValue({ collections: [] })
    const svc = new QdrantService('http://localhost:6333')
    expect(await svc.collectionExists()).toBe(false)
  })

  it('returns false on API error', async () => {
    mockClient.getCollections.mockRejectedValue(new Error('ECONNREFUSED'))
    const svc = new QdrantService('http://localhost:6333')
    expect(await svc.collectionExists()).toBe(false)
  })
})

describe('QdrantService.ensureCollection', () => {
  it('creates collection when it does not exist', async () => {
    mockClient.getCollections.mockResolvedValue({ collections: [] })
    mockClient.createCollection.mockResolvedValue({ result: true })
    mockClient.createPayloadIndex.mockResolvedValue({ result: true })
    const svc = new QdrantService('http://localhost:6333')
    await svc.ensureCollection()
    expect(mockClient.createCollection).toHaveBeenCalledWith('mutual_funds', {
      vectors: { size: 768, distance: 'Cosine' },
    })
  })

  it('skips creation if collection already exists', async () => {
    mockClient.getCollections.mockResolvedValue({ collections: [{ name: 'mutual_funds' }] })
    const svc = new QdrantService('http://localhost:6333')
    await svc.ensureCollection()
    expect(mockClient.createCollection).not.toHaveBeenCalled()
  })

  it('creates payload indexes on new collection', async () => {
    mockClient.getCollections.mockResolvedValue({ collections: [] })
    mockClient.createCollection.mockResolvedValue({ result: true })
    mockClient.createPayloadIndex.mockResolvedValue({ result: true })
    const svc = new QdrantService('http://localhost:6333')
    await svc.ensureCollection()
    expect(mockClient.createPayloadIndex).toHaveBeenCalledWith('mutual_funds', {
      field_name: 'fund_name',
      field_schema: 'keyword',
    })
    expect(mockClient.createPayloadIndex).toHaveBeenCalledTimes(5)
  })

  it('respects custom collection name', async () => {
    mockClient.getCollections.mockResolvedValue({ collections: [] })
    mockClient.createCollection.mockResolvedValue({ result: true })
    mockClient.createPayloadIndex.mockResolvedValue({ result: true })
    const svc = new QdrantService('http://localhost:6333', { collectionName: 'my_funds' })
    await svc.ensureCollection()
    expect(mockClient.createCollection).toHaveBeenCalledWith('my_funds', expect.anything())
  })
})

describe('QdrantService.upsertPoints', () => {
  it('calls qdrant upsert with mapped points', async () => {
    mockClient.upsert.mockResolvedValue({ result: { status: 'ok' } })
    const svc = new QdrantService('http://localhost:6333')
    const chunk = makeChunk()
    await svc.upsertPoints([chunk], [FAKE_VECTOR])
    expect(mockClient.upsert).toHaveBeenCalledWith('mutual_funds', expect.objectContaining({
      wait: true,
      points: [expect.objectContaining({
        vector: FAKE_VECTOR,
        payload: expect.objectContaining({
          fund_name: 'SBI Bluechip Fund',
          section_type: 'fund_overview',
        }),
      })],
    }))
  })

  it('does nothing for empty chunks array', async () => {
    const svc = new QdrantService('http://localhost:6333')
    await svc.upsertPoints([], [])
    expect(mockClient.upsert).not.toHaveBeenCalled()
  })
})

describe('QdrantService.deletePoints', () => {
  it('calls qdrant delete', async () => {
    mockClient.delete.mockResolvedValue({ result: { status: 'ok' } })
    const svc = new QdrantService('http://localhost:6333')
    await svc.deletePoints(['abc123'.padEnd(64, '0')])
    expect(mockClient.delete).toHaveBeenCalledWith('mutual_funds', expect.objectContaining({
      wait: true,
    }))
  })

  it('does nothing for empty id list', async () => {
    const svc = new QdrantService('http://localhost:6333')
    await svc.deletePoints([])
    expect(mockClient.delete).not.toHaveBeenCalled()
  })
})

describe('QdrantService.getExistingIds', () => {
  it('returns set of found ids', async () => {
    const chunkId = 'abc123'.padEnd(64, '0')
    const uuid = `${chunkId.slice(0,8)}-${chunkId.slice(8,12)}-${chunkId.slice(12,16)}-${chunkId.slice(16,20)}-${chunkId.slice(20,32)}`
    mockClient.retrieve.mockResolvedValue([{ id: uuid }])
    const svc = new QdrantService('http://localhost:6333')
    const existing = await svc.getExistingIds([chunkId])
    expect(existing.has(chunkId)).toBe(true)
  })

  it('returns empty set for unknown ids', async () => {
    mockClient.retrieve.mockResolvedValue([])
    const svc = new QdrantService('http://localhost:6333')
    const existing = await svc.getExistingIds(['abc123'.padEnd(64, '0')])
    expect(existing.size).toBe(0)
  })

  it('returns empty set for empty input', async () => {
    const svc = new QdrantService('http://localhost:6333')
    const existing = await svc.getExistingIds([])
    expect(existing.size).toBe(0)
    expect(mockClient.retrieve).not.toHaveBeenCalled()
  })
})

describe('QdrantService.search', () => {
  it('returns mapped search results', async () => {
    mockClient.search.mockResolvedValue([
      {
        id: 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee',
        score: 0.92,
        payload: {
          fund_name: 'SBI Bluechip Fund',
          section_type: 'fund_overview',
          content: 'some content',
        },
      },
    ])
    const svc = new QdrantService('http://localhost:6333')
    const results = await svc.search(FAKE_VECTOR, { limit: 5 })
    expect(results).toHaveLength(1)
    expect(results[0].score).toBe(0.92)
    expect(results[0].payload.fund_name).toBe('SBI Bluechip Fund')
  })

  it('passes limit to qdrant client', async () => {
    mockClient.search.mockResolvedValue([])
    const svc = new QdrantService('http://localhost:6333')
    await svc.search(FAKE_VECTOR, { limit: 3 })
    expect(mockClient.search).toHaveBeenCalledWith('mutual_funds', expect.objectContaining({
      limit: 3,
    }))
  })

  it('applies section_type filter when provided', async () => {
    mockClient.search.mockResolvedValue([])
    const svc = new QdrantService('http://localhost:6333')
    await svc.search(FAKE_VECTOR, { filter: { section_type: 'holdings' } })
    expect(mockClient.search).toHaveBeenCalledWith('mutual_funds', expect.objectContaining({
      filter: expect.objectContaining({
        must: expect.arrayContaining([
          { key: 'section_type', match: { value: 'holdings' } },
        ]),
      }),
    }))
  })

  it('does not include filter key when no filter provided', async () => {
    mockClient.search.mockResolvedValue([])
    const svc = new QdrantService('http://localhost:6333')
    await svc.search(FAKE_VECTOR)
    const call = mockClient.search.mock.calls[0][1]
    expect(call).not.toHaveProperty('filter')
  })
})

describe('QdrantService.getCollectionInfo', () => {
  it('returns collection stats', async () => {
    mockClient.getCollection.mockResolvedValue({
      indexed_vectors_count: 1000,
      points_count: 1000,
      status: 'green',
    })
    const svc = new QdrantService('http://localhost:6333')
    const info = await svc.getCollectionInfo()
    expect(info.vectors_count).toBe(1000)
    expect(info.status).toBe('green')
  })

  it('defaults vectors_count and points_count to 0 when null', async () => {
    mockClient.getCollection.mockResolvedValue({
      indexed_vectors_count: null,
      points_count: null,
      status: 'yellow',
    })
    const svc = new QdrantService('http://localhost:6333')
    const info = await svc.getCollectionInfo()
    expect(info.vectors_count).toBe(0)
    expect(info.points_count).toBe(0)
  })
})

describe('QdrantService.deleteCollection', () => {
  it('deletes collection when it exists', async () => {
    mockClient.getCollections.mockResolvedValue({ collections: [{ name: 'mutual_funds' }] })
    mockClient.deleteCollection.mockResolvedValue({ result: true })
    const svc = new QdrantService('http://localhost:6333')
    await svc.deleteCollection()
    expect(mockClient.deleteCollection).toHaveBeenCalledWith('mutual_funds')
  })

  it('skips deletion when collection does not exist', async () => {
    mockClient.getCollections.mockResolvedValue({ collections: [] })
    const svc = new QdrantService('http://localhost:6333')
    await svc.deleteCollection()
    expect(mockClient.deleteCollection).not.toHaveBeenCalled()
  })
})

describe('QdrantService.createPayloadIndex', () => {
  it('creates a keyword index for the given field', async () => {
    mockClient.createPayloadIndex.mockResolvedValue({ result: true })
    const svc = new QdrantService('http://localhost:6333')
    await svc.createPayloadIndex('category')
    expect(mockClient.createPayloadIndex).toHaveBeenCalledWith('mutual_funds', {
      field_name: 'category',
      field_schema: 'keyword',
    })
  })
})

describe('QdrantService.reindex', () => {
  it('deletes and recreates collection', async () => {
    // First call: collection exists (for deleteCollection)
    // Second call: collection is gone (for ensureCollection)
    mockClient.getCollections
      .mockResolvedValueOnce({ collections: [{ name: 'mutual_funds' }] })
      .mockResolvedValueOnce({ collections: [] })
    mockClient.deleteCollection.mockResolvedValue({ result: true })
    mockClient.createCollection.mockResolvedValue({ result: true })
    mockClient.createPayloadIndex.mockResolvedValue({ result: true })

    const svc = new QdrantService('http://localhost:6333')
    await svc.reindex()

    expect(mockClient.deleteCollection).toHaveBeenCalledWith('mutual_funds')
    expect(mockClient.createCollection).toHaveBeenCalledWith('mutual_funds', expect.anything())
    expect(mockClient.createPayloadIndex).toHaveBeenCalledTimes(5)
  })
})

describe('QdrantService — score threshold', () => {
  it('passes score_threshold to qdrant search', async () => {
    mockClient.search.mockResolvedValue([])
    const svc = new QdrantService('http://localhost:6333')
    await svc.search(FAKE_VECTOR, { scoreThreshold: 0.75 })
    expect(mockClient.search).toHaveBeenCalledWith('mutual_funds', expect.objectContaining({
      score_threshold: 0.75,
    }))
  })

  it('uses 0 as default score_threshold', async () => {
    mockClient.search.mockResolvedValue([])
    const svc = new QdrantService('http://localhost:6333')
    await svc.search(FAKE_VECTOR)
    expect(mockClient.search).toHaveBeenCalledWith('mutual_funds', expect.objectContaining({
      score_threshold: 0,
    }))
  })
})

describe('QdrantService — metadata completeness', () => {
  const REQUIRED_PAYLOAD_FIELDS = [
    'fund_name', 'amc_name', 'category', 'source_name', 'source_url',
    'last_scraped_date', 'section_name',
  ]

  it('upsertPoints stores all 7 required metadata fields in payload', async () => {
    mockClient.upsert.mockResolvedValue({ result: { status: 'ok' } })
    const svc = new QdrantService('http://localhost:6333')
    const chunk = makeChunk()
    await svc.upsertPoints([chunk], [FAKE_VECTOR])

    const upsertCall = mockClient.upsert.mock.calls[0][1]
    const payload = upsertCall.points[0].payload as Record<string, unknown>

    for (const field of REQUIRED_PAYLOAD_FIELDS) {
      expect(payload).toHaveProperty(field)
    }
  })

  it('payload has section_name equal to section_heading', async () => {
    mockClient.upsert.mockResolvedValue({ result: { status: 'ok' } })
    const svc = new QdrantService('http://localhost:6333')
    const chunk = makeChunk({ section_heading: 'Fund Overview' })
    await svc.upsertPoints([chunk], [FAKE_VECTOR])

    const payload = mockClient.upsert.mock.calls[0][1].points[0].payload as Record<string, unknown>
    expect(payload.section_name).toBe('Fund Overview')
    expect(payload.section_heading).toBe('Fund Overview')
  })

  it('payload has last_scraped_date equal to scrape_date', async () => {
    mockClient.upsert.mockResolvedValue({ result: { status: 'ok' } })
    const svc = new QdrantService('http://localhost:6333')
    const chunk = makeChunk({ scrape_date: '2024-06-01T00:00:00.000Z' })
    await svc.upsertPoints([chunk], [FAKE_VECTOR])

    const payload = mockClient.upsert.mock.calls[0][1].points[0].payload as Record<string, unknown>
    expect(payload.last_scraped_date).toBe('2024-06-01T00:00:00.000Z')
    expect(payload.scrape_date).toBe('2024-06-01T00:00:00.000Z')
  })
})
