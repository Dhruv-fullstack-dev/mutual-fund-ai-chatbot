import { describe, it, expect, vi, beforeEach } from 'vitest'

const mockCollectionExists = vi.hoisted(() => vi.fn<() => Promise<boolean>>().mockResolvedValue(true))
const mockGetCollectionInfo = vi.hoisted(() =>
  vi.fn<() => Promise<{ name: string; vectors_count: number; points_count: number; status: string }>>().mockResolvedValue({
    name: 'mutual_funds',
    vectors_count: 2500,
    points_count: 2500,
    status: 'green',
  }),
)

vi.mock('@/lib/api/services', () => ({
  getQdrantService: () => ({
    collectionExists: mockCollectionExists,
    getCollectionInfo: mockGetCollectionInfo,
  }),
}))

import { GET } from '@/app/api/metadata/route'

beforeEach(() => {
  vi.clearAllMocks()
  mockCollectionExists.mockResolvedValue(true)
  mockGetCollectionInfo.mockResolvedValue({
    name: 'mutual_funds',
    vectors_count: 2500,
    points_count: 2500,
    status: 'green',
  })
})

// ---------------------------------------------------------------------------
// Response shape
// ---------------------------------------------------------------------------

describe('GET /api/metadata — response shape', () => {
  it('returns 200', async () => {
    const res = await GET()
    expect(res.status).toBe(200)
  })

  it('returns collection name', async () => {
    const res = await GET()
    const body = await res.json()
    expect(body.collection).toBe('mutual_funds')
  })

  it('returns collection_exists flag', async () => {
    const res = await GET()
    const body = await res.json()
    expect(body.collection_exists).toBe(true)
  })

  it('returns points_count', async () => {
    const res = await GET()
    const body = await res.json()
    expect(body.points_count).toBe(2500)
  })

  it('returns vectors_count', async () => {
    const res = await GET()
    const body = await res.json()
    expect(body.vectors_count).toBe(2500)
  })

  it('returns collection_status', async () => {
    const res = await GET()
    const body = await res.json()
    expect(body.collection_status).toBe('green')
  })

  it('returns model info object', async () => {
    const res = await GET()
    const body = await res.json()
    expect(body.model).toHaveProperty('embedding')
    expect(body.model).toHaveProperty('generation')
    expect(body.model).toHaveProperty('embedding_dimensions')
  })

  it('returns known model names', async () => {
    const res = await GET()
    const body = await res.json()
    expect(body.model.embedding).toBe('text-embedding-004')
    expect(body.model.generation).toBe('gemini-2.5-flash')
    expect(body.model.embedding_dimensions).toBe(768)
  })

  it('returns sources list', async () => {
    const res = await GET()
    const body = await res.json()
    expect(Array.isArray(body.sources)).toBe(true)
    expect(body.sources).toContain('value_research')
    expect(body.sources).toContain('morningstar')
  })

  it('returns timestamp', async () => {
    const res = await GET()
    const body = await res.json()
    expect(typeof body.timestamp).toBe('string')
    expect(() => new Date(body.timestamp)).not.toThrow()
  })

  it('returns Content-Type application/json', async () => {
    const res = await GET()
    expect(res.headers.get('content-type')).toContain('application/json')
  })
})

// ---------------------------------------------------------------------------
// Collection does not exist
// ---------------------------------------------------------------------------

describe('GET /api/metadata — collection not found', () => {
  it('returns 200 even when collection is missing', async () => {
    mockCollectionExists.mockResolvedValue(false)
    const res = await GET()
    expect(res.status).toBe(200)
  })

  it('returns collection_exists=false', async () => {
    mockCollectionExists.mockResolvedValue(false)
    const res = await GET()
    const body = await res.json()
    expect(body.collection_exists).toBe(false)
  })

  it('returns zero counts when collection is missing', async () => {
    mockCollectionExists.mockResolvedValue(false)
    const res = await GET()
    const body = await res.json()
    expect(body.points_count).toBe(0)
    expect(body.vectors_count).toBe(0)
  })

  it('still returns model info when collection is missing', async () => {
    mockCollectionExists.mockResolvedValue(false)
    const res = await GET()
    const body = await res.json()
    expect(body.model.embedding).toBe('text-embedding-004')
  })
})

// ---------------------------------------------------------------------------
// Qdrant error — graceful degradation
// ---------------------------------------------------------------------------

describe('GET /api/metadata — Qdrant error', () => {
  it('returns 200 even when Qdrant fails', async () => {
    mockCollectionExists.mockRejectedValue(new Error('ECONNREFUSED'))
    const res = await GET()
    expect(res.status).toBe(200)
  })

  it('returns safe defaults when Qdrant fails', async () => {
    mockCollectionExists.mockRejectedValue(new Error('timeout'))
    const res = await GET()
    const body = await res.json()
    expect(body.points_count).toBe(0)
    expect(body.collection_exists).toBe(false)
  })

  it('still includes model info when Qdrant fails', async () => {
    mockCollectionExists.mockRejectedValue(new Error('connection refused'))
    const res = await GET()
    const body = await res.json()
    expect(body.model).toBeDefined()
    expect(body.sources).toBeDefined()
  })
})
