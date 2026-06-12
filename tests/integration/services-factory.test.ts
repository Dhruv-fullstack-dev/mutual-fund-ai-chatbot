/**
 * Integration: services.ts singleton factories
 *
 * Tests that factory functions create valid instances, the singleton pattern
 * works correctly, and missing required env vars throw with descriptive messages.
 * Uses vi.resetModules() + dynamic import per test to get fresh module state.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

beforeEach(() => {
  vi.resetModules()
  vi.stubEnv('QDRANT_URL', 'http://localhost:6333')
  vi.stubEnv('QDRANT_API_KEY', 'test-qdrant-key')
  vi.stubEnv('GEMINI_API_KEY', 'test-gemini-key')
})

afterEach(() => {
  vi.unstubAllEnvs()
})

// ---------------------------------------------------------------------------
// getQdrantService
// ---------------------------------------------------------------------------

describe('getQdrantService()', () => {
  it('returns a QdrantService with expected interface', async () => {
    const { getQdrantService } = await import('@/lib/api/services')
    const service = getQdrantService()
    expect(service).toBeDefined()
    expect(typeof service.collectionExists).toBe('function')
    expect(typeof service.search).toBe('function')
  })

  it('is a singleton — second call returns same instance', async () => {
    const { getQdrantService } = await import('@/lib/api/services')
    const a = getQdrantService()
    const b = getQdrantService()
    expect(a).toBe(b)
  })

  it('falls back to http://localhost:6333 when QDRANT_URL is not set', async () => {
    vi.stubEnv('QDRANT_URL', '')
    const { getQdrantService } = await import('@/lib/api/services')
    const service = getQdrantService()
    expect(service).toBeDefined()
  })
})

// ---------------------------------------------------------------------------
// getRagPipeline
// ---------------------------------------------------------------------------

describe('getRagPipeline()', () => {
  it('returns a RagPipeline with run() method', async () => {
    const { getRagPipeline } = await import('@/lib/api/services')
    const pipeline = getRagPipeline()
    expect(pipeline).toBeDefined()
    expect(typeof pipeline.run).toBe('function')
  })

  it('is a singleton — second call returns same instance', async () => {
    const { getRagPipeline } = await import('@/lib/api/services')
    const a = getRagPipeline()
    const b = getRagPipeline()
    expect(a).toBe(b)
  })

  it('throws when GEMINI_API_KEY is missing', async () => {
    vi.stubEnv('GEMINI_API_KEY', '')
    const { getRagPipeline } = await import('@/lib/api/services')
    expect(() => getRagPipeline()).toThrow('Missing required environment variable: GEMINI_API_KEY')
  })
})

// ---------------------------------------------------------------------------
// getAnswerPipeline
// ---------------------------------------------------------------------------

describe('getAnswerPipeline()', () => {
  it('returns an AnswerPipeline with run() method', async () => {
    const { getAnswerPipeline } = await import('@/lib/api/services')
    const pipeline = getAnswerPipeline()
    expect(pipeline).toBeDefined()
    expect(typeof pipeline.run).toBe('function')
  })

  it('throws when GEMINI_API_KEY is missing', async () => {
    vi.stubEnv('GEMINI_API_KEY', '')
    const { getAnswerPipeline } = await import('@/lib/api/services')
    expect(() => getAnswerPipeline()).toThrow('Missing required environment variable: GEMINI_API_KEY')
  })
})

// ---------------------------------------------------------------------------
// chatRateLimiter
// ---------------------------------------------------------------------------

describe('chatRateLimiter', () => {
  it('is exported and returns boolean from check()', async () => {
    const { chatRateLimiter } = await import('@/lib/api/services')
    expect(chatRateLimiter).toBeDefined()
    const result = chatRateLimiter.check('test-ip')
    expect(typeof result).toBe('boolean')
  })

  it('allows requests under the rate limit', async () => {
    const { chatRateLimiter } = await import('@/lib/api/services')
    const allowed = chatRateLimiter.check('unique-factory-test-ip')
    expect(allowed).toBe(true)
  })
})
