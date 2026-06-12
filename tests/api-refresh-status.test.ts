import { describe, it, expect, vi, beforeEach } from 'vitest'

const mockCollectionExists = vi.hoisted(() => vi.fn<() => Promise<boolean>>().mockResolvedValue(true))
const mockGetCollectionInfo = vi.hoisted(() =>
  vi.fn<() => Promise<{ name: string; vectors_count: number; points_count: number; status: string }>>().mockResolvedValue({
    name: 'mutual_funds',
    vectors_count: 1234,
    points_count: 1234,
    status: 'green',
  }),
)

vi.mock('@/lib/api/services', () => ({
  getQdrantService: () => ({
    collectionExists: mockCollectionExists,
    getCollectionInfo: mockGetCollectionInfo,
  }),
}))

import { GET } from '@/app/api/refresh-status/route'

beforeEach(() => {
  vi.clearAllMocks()
  mockCollectionExists.mockResolvedValue(true)
  mockGetCollectionInfo.mockResolvedValue({
    name: 'mutual_funds',
    vectors_count: 1234,
    points_count: 1234,
    status: 'green',
  })
})

// ---------------------------------------------------------------------------
// Collection exists
// ---------------------------------------------------------------------------

describe('GET /api/refresh-status — collection exists', () => {
  it('returns 200', async () => {
    const res = await GET()
    expect(res.status).toBe(200)
  })

  it('returns collection name', async () => {
    const res = await GET()
    const body = await res.json()
    expect(body.collection).toBe('mutual_funds')
  })

  it('returns points_count from Qdrant', async () => {
    const res = await GET()
    const body = await res.json()
    expect(body.points_count).toBe(1234)
  })

  it('returns vectors_count from Qdrant', async () => {
    const res = await GET()
    const body = await res.json()
    expect(body.vectors_count).toBe(1234)
  })

  it('returns status from Qdrant collection info', async () => {
    const res = await GET()
    const body = await res.json()
    expect(body.status).toBe('green')
  })

  it('returns timestamp', async () => {
    const res = await GET()
    const body = await res.json()
    expect(body).toHaveProperty('timestamp')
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

describe('GET /api/refresh-status — collection not found', () => {
  it('returns 200 with not_found status', async () => {
    mockCollectionExists.mockResolvedValue(false)
    const res = await GET()
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body.status).toBe('not_found')
  })

  it('returns zero counts when collection does not exist', async () => {
    mockCollectionExists.mockResolvedValue(false)
    const res = await GET()
    const body = await res.json()
    expect(body.points_count).toBe(0)
    expect(body.vectors_count).toBe(0)
  })

  it('does not call getCollectionInfo when collection does not exist', async () => {
    mockCollectionExists.mockResolvedValue(false)
    await GET()
    expect(mockGetCollectionInfo).not.toHaveBeenCalled()
  })

  it('includes a helpful message when collection is missing', async () => {
    mockCollectionExists.mockResolvedValue(false)
    const res = await GET()
    const body = await res.json()
    expect(typeof body.message).toBe('string')
    expect(body.message.length).toBeGreaterThan(0)
  })
})

// ---------------------------------------------------------------------------
// Qdrant error
// ---------------------------------------------------------------------------

describe('GET /api/refresh-status — Qdrant error', () => {
  it('returns 503 when Qdrant is unreachable', async () => {
    mockCollectionExists.mockRejectedValue(new Error('ECONNREFUSED'))
    const res = await GET()
    expect(res.status).toBe(503)
  })

  it('error response includes SERVICE_UNAVAILABLE code', async () => {
    mockCollectionExists.mockRejectedValue(new Error('connection refused'))
    const res = await GET()
    const body = await res.json()
    expect(body.code).toBe('SERVICE_UNAVAILABLE')
  })
})
