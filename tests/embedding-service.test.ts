import { describe, it, expect, vi, beforeEach } from 'vitest'

// Mock BEFORE importing the module under test
vi.mock('@google/generative-ai', () => {
  const mockEmbedContent = vi.fn()
  const mockGetGenerativeModel = vi.fn().mockReturnValue({ embedContent: mockEmbedContent })
  const MockGoogleGenerativeAI = vi.fn().mockImplementation(() => ({
    getGenerativeModel: mockGetGenerativeModel,
  }))
  return {
    GoogleGenerativeAI: MockGoogleGenerativeAI,
    _mockEmbedContent: mockEmbedContent,
  }
})

import { EmbeddingService } from '@/lib/embeddings/embedding-service'
import * as genAiModule from '@google/generative-ai'

const mockEmbedContent = (genAiModule as unknown as { _mockEmbedContent: ReturnType<typeof vi.fn> })._mockEmbedContent
const FAKE_VECTOR = Array.from({ length: 768 }, (_, i) => i / 768)

beforeEach(() => {
  vi.clearAllMocks()
  mockEmbedContent.mockResolvedValue({ embedding: { values: FAKE_VECTOR } })
})

describe('EmbeddingService', () => {
  it('returns a 768-dimension vector', async () => {
    const svc = new EmbeddingService('test-key')
    const vector = await svc.embed('hello world')
    expect(vector).toHaveLength(768)
    expect(vector[0]).toBeCloseTo(0)
  })

  it('passes text to the model', async () => {
    const svc = new EmbeddingService('test-key')
    await svc.embed('SBI Bluechip Fund returns')
    expect(mockEmbedContent).toHaveBeenCalledWith('SBI Bluechip Fund returns')
  })

  it('tracks char count in stats', async () => {
    const svc = new EmbeddingService('test-key')
    await svc.embed('hello') // 5 chars
    await svc.embed('world') // 5 chars
    expect(svc.getStats().total_chars).toBe(10)
  })

  it('tracks request count in stats', async () => {
    const svc = new EmbeddingService('test-key')
    await svc.embed('a')
    await svc.embed('b')
    await svc.embed('c')
    expect(svc.getStats().total_requests).toBe(3)
  })

  it('tracks estimated cost in stats', async () => {
    const svc = new EmbeddingService('test-key')
    await svc.embed('a'.repeat(1000))
    const stats = svc.getStats()
    expect(stats.estimated_cost_usd).toBeGreaterThan(0)
    expect(stats.estimated_cost_usd).toBeCloseTo(0.00004)
  })

  it('resets stats', async () => {
    const svc = new EmbeddingService('test-key')
    await svc.embed('text')
    svc.resetStats()
    const stats = svc.getStats()
    expect(stats.total_chars).toBe(0)
    expect(stats.total_requests).toBe(0)
    expect(stats.estimated_cost_usd).toBe(0)
  })

  it('embedBatch returns one vector per input', async () => {
    const svc = new EmbeddingService('test-key')
    const texts = ['fund A', 'fund B', 'fund C']
    const vectors = await svc.embedBatch(texts)
    expect(vectors).toHaveLength(3)
    expect(mockEmbedContent).toHaveBeenCalledTimes(3)
  })

  it('retries on retryable error (429)', async () => {
    const svc = new EmbeddingService('test-key', { retries: 2, retryDelayMs: 1 })
    mockEmbedContent
      .mockRejectedValueOnce(new Error('429 rate limit exceeded'))
      .mockResolvedValueOnce({ embedding: { values: FAKE_VECTOR } })

    const vector = await svc.embed('retry me')
    expect(vector).toHaveLength(768)
    expect(mockEmbedContent).toHaveBeenCalledTimes(2)
  })

  it('throws after exhausting retries on persistent error', async () => {
    const svc = new EmbeddingService('test-key', { retries: 2, retryDelayMs: 1 })
    mockEmbedContent.mockRejectedValue(new Error('429 rate limit'))

    await expect(svc.embed('text')).rejects.toThrow('429')
    expect(mockEmbedContent).toHaveBeenCalledTimes(3) // initial + 2 retries
  })

  it('does not retry on non-retryable error', async () => {
    const svc = new EmbeddingService('test-key', { retries: 3, retryDelayMs: 1 })
    mockEmbedContent.mockRejectedValue(new Error('invalid API key'))

    await expect(svc.embed('text')).rejects.toThrow('invalid API key')
    expect(mockEmbedContent).toHaveBeenCalledTimes(1)
  })

  it('getStats returns a copy, not a reference', async () => {
    const svc = new EmbeddingService('test-key')
    await svc.embed('text')
    const stats1 = svc.getStats()
    await svc.embed('more text')
    const stats2 = svc.getStats()
    expect(stats1.total_requests).toBe(1)
    expect(stats2.total_requests).toBe(2)
  })

  it('logs a warning when API returns unexpected vector dimensions', async () => {
    // Return a vector of wrong size (100 instead of 768)
    const shortVector = Array.from({ length: 100 }, () => 0.1)
    mockEmbedContent.mockResolvedValueOnce({ embedding: { values: shortVector } })

    const svc = new EmbeddingService('test-key')
    const vector = await svc.embed('test text')
    // Should still return the vector (warning only, no throw)
    expect(vector).toHaveLength(100)
    expect(vector[0]).toBeCloseTo(0.1)
  })
})
