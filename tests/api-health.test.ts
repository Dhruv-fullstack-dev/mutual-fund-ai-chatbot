import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

const mockCollectionExists = vi.hoisted(() => vi.fn<() => Promise<boolean>>().mockResolvedValue(true))

vi.mock('@/lib/api/services', () => ({
  getQdrantService: () => ({ collectionExists: mockCollectionExists }),
}))

import { GET } from '@/app/api/health/route'

beforeEach(() => {
  vi.clearAllMocks()
  mockCollectionExists.mockResolvedValue(true)
  vi.stubEnv('GEMINI_API_KEY', 'test-gemini-key')
})

afterEach(() => {
  vi.unstubAllEnvs()
})

// ---------------------------------------------------------------------------
// Status codes and response shape
// ---------------------------------------------------------------------------

describe('GET /api/health — response shape', () => {
  it('returns 200', async () => {
    const res = await GET()
    expect(res.status).toBe(200)
  })

  it('response contains status field', async () => {
    const res = await GET()
    const body = await res.json()
    expect(body).toHaveProperty('status')
  })

  it('response contains services.qdrant field', async () => {
    const res = await GET()
    const body = await res.json()
    expect(body.services).toHaveProperty('qdrant')
  })

  it('response contains services.gemini field', async () => {
    const res = await GET()
    const body = await res.json()
    expect(body.services).toHaveProperty('gemini')
  })

  it('response contains timestamp', async () => {
    const res = await GET()
    const body = await res.json()
    expect(body).toHaveProperty('timestamp')
    expect(typeof body.timestamp).toBe('string')
    expect(() => new Date(body.timestamp)).not.toThrow()
  })

  it('response contains version', async () => {
    const res = await GET()
    const body = await res.json()
    expect(body).toHaveProperty('version')
  })

  it('returns Content-Type application/json', async () => {
    const res = await GET()
    expect(res.headers.get('content-type')).toContain('application/json')
  })
})

// ---------------------------------------------------------------------------
// Qdrant healthy
// ---------------------------------------------------------------------------

describe('GET /api/health — Qdrant healthy', () => {
  it('reports qdrant status ok when collection exists', async () => {
    mockCollectionExists.mockResolvedValue(true)
    const res = await GET()
    const body = await res.json()
    expect(body.services.qdrant.status).toBe('ok')
  })

  it('reports overall status ok when all services healthy', async () => {
    mockCollectionExists.mockResolvedValue(true)
    const res = await GET()
    const body = await res.json()
    expect(body.status).toBe('ok')
  })

  it('reports qdrant status ok even when collection does not yet exist (Qdrant is reachable)', async () => {
    // Qdrant is up but collection hasn't been created yet (empty index)
    mockCollectionExists.mockResolvedValue(false)
    const res = await GET()
    const body = await res.json()
    expect(body.services.qdrant.status).toBe('ok')
    expect(body.services.qdrant.collection_exists).toBe(false)
    expect(body.status).toBe('ok') // overall is still ok — Qdrant is reachable
  })
})

// ---------------------------------------------------------------------------
// Qdrant down
// ---------------------------------------------------------------------------

describe('GET /api/health — Qdrant down', () => {
  it('reports qdrant status error when connection fails', async () => {
    mockCollectionExists.mockRejectedValue(new Error('ECONNREFUSED'))
    const res = await GET()
    const body = await res.json()
    expect(body.services.qdrant.status).toBe('error')
  })

  it('reports overall status degraded when Qdrant is down', async () => {
    mockCollectionExists.mockRejectedValue(new Error('connection refused'))
    const res = await GET()
    const body = await res.json()
    expect(body.status).toBe('degraded')
  })

  it('still returns 200 even when Qdrant is down', async () => {
    mockCollectionExists.mockRejectedValue(new Error('timeout'))
    const res = await GET()
    expect(res.status).toBe(200)
  })
})

// ---------------------------------------------------------------------------
// Gemini configuration
// ---------------------------------------------------------------------------

describe('GET /api/health — Gemini configuration', () => {
  it('reports gemini status ok when API key is set', async () => {
    vi.stubEnv('GEMINI_API_KEY', 'my-api-key')
    const res = await GET()
    const body = await res.json()
    expect(body.services.gemini.status).toBe('ok')
  })

  it('reports gemini status not_configured when API key is missing', async () => {
    vi.stubEnv('GEMINI_API_KEY', '')
    const res = await GET()
    const body = await res.json()
    expect(body.services.gemini.status).toBe('not_configured')
  })

  it('reports overall status degraded when Gemini key is missing', async () => {
    vi.stubEnv('GEMINI_API_KEY', '')
    const res = await GET()
    const body = await res.json()
    expect(body.status).toBe('degraded')
  })

  it('gemini response includes model name', async () => {
    const res = await GET()
    const body = await res.json()
    expect(body.services.gemini.model).toBe('gemini-2.5-flash')
  })
})
