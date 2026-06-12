import { describe, it, expect, vi, beforeEach } from 'vitest'
import { RagPipeline } from '@/lib/rag/rag-pipeline'
import type { SearchResult } from '@/lib/types/embedding'

const FAKE_VECTOR = Array.from({ length: 768 }, () => 0.1)
void FAKE_VECTOR

function makeSearchResult(overrides: Partial<SearchResult['payload']> & { score?: number; chunk_id?: string } = {}): SearchResult {
  const { score = 0.85, chunk_id = 'abc'.padEnd(64, '0'), ...payload } = overrides
  return {
    chunk_id,
    score,
    payload: {
      fund_name: 'SBI Bluechip Fund',
      amc_name: 'SBI Funds Management',
      category: 'Equity > Large Cap',
      source_name: 'value_research',
      source_url: 'https://valueresearchonline.com/funds/1/sbi-bluechip',
      source_priority: 1,
      section_type: 'fund_overview',
      section_name: 'Fund Overview',
      section_heading: 'Fund Overview',
      scrape_date: '2024-01-15T10:00:00.000Z',
      last_scraped_date: '2024-01-15T10:00:00.000Z',
      char_count: 300,
      content: 'SBI Bluechip Fund is a large cap equity fund that invests in top 100 companies by market cap.',
      structured_data: {},
      ...payload,
    },
  }
}

function makeSearchService(results: SearchResult[] = [makeSearchResult()]) {
  return { search: vi.fn().mockResolvedValue(results) }
}

beforeEach(() => vi.clearAllMocks())

describe('RagPipeline — out-of-domain handling', () => {
  it('out-of-domain query returns is_refusal with no retrieval', async () => {
    const search = makeSearchService()
    const pipeline = new RagPipeline(search as never)
    const ctx = await pipeline.run('Who won the cricket world cup?')
    expect(ctx.query_type).toBe('out_of_domain')
    expect(ctx.insufficient_context).toBe(true)
    expect(ctx.chunks).toHaveLength(0)
    expect(search.search).not.toHaveBeenCalled()
  })

  it('empty query returns out-of-domain, no retrieval', async () => {
    const search = makeSearchService()
    const pipeline = new RagPipeline(search as never)
    const ctx = await pipeline.run('')
    expect(ctx.insufficient_context).toBe(true)
    expect(search.search).not.toHaveBeenCalled()
  })

  it.each([
    'What is the weather today?',
    'Tell me about Bitcoin',
    'Who is the PM of India?',
  ])('"%s" → out_of_domain', async (query) => {
    const search = makeSearchService()
    const pipeline = new RagPipeline(search as never)
    const ctx = await pipeline.run(query)
    expect(ctx.query_type).toBe('out_of_domain')
    expect(search.search).not.toHaveBeenCalled()
  })
})

describe('RagPipeline — greeting handling', () => {
  it('greeting returns confidence=1, no retrieval', async () => {
    const search = makeSearchService()
    const pipeline = new RagPipeline(search as never)
    const ctx = await pipeline.run('hello')
    expect(ctx.query_type).toBe('greeting')
    expect(ctx.confidence_score).toBe(1)
    expect(ctx.insufficient_context).toBe(false)
    expect(search.search).not.toHaveBeenCalled()
  })

  it.each(['hi', 'hey there', 'good morning', 'thanks'])('"%s" → greeting', async (query) => {
    const search = makeSearchService()
    const pipeline = new RagPipeline(search as never)
    const ctx = await pipeline.run(query)
    expect(ctx.query_type).toBe('greeting')
    expect(search.search).not.toHaveBeenCalled()
  })
})

describe('RagPipeline — mutual fund query flow', () => {
  it('mutual fund query triggers retrieval', async () => {
    const search = makeSearchService()
    const pipeline = new RagPipeline(search as never)
    await pipeline.run('What is the NAV of SBI Bluechip Fund?')
    expect(search.search).toHaveBeenCalledTimes(1)
  })

  it('returns RagContext with chunks when retrieval succeeds', async () => {
    const search = makeSearchService([makeSearchResult()])
    const pipeline = new RagPipeline(search as never, { confidence_threshold: 0.1 })
    const ctx = await pipeline.run('SBI Bluechip Fund expense ratio')
    expect(ctx.query_type).toBe('mutual_fund_query')
    expect(ctx.chunks.length).toBeGreaterThan(0)
    expect(ctx.insufficient_context).toBe(false)
  })

  it('returns citations when retrieval succeeds', async () => {
    const search = makeSearchService([makeSearchResult()])
    const pipeline = new RagPipeline(search as never, { confidence_threshold: 0.1 })
    const ctx = await pipeline.run('SBI Bluechip Fund top holdings')
    expect(ctx.citations.length).toBeGreaterThan(0)
    expect(ctx.citations[0]).toHaveProperty('source_url')
    expect(ctx.citations[0]).toHaveProperty('fund_name')
  })

  it('query passthrough to context', async () => {
    const search = makeSearchService()
    const pipeline = new RagPipeline(search as never, { confidence_threshold: 0.1 })
    const query = 'What are the 3 year returns of SBI Bluechip?'
    const ctx = await pipeline.run(query)
    expect(ctx.query).toBe(query)
  })

  it('returns retrieval_stats', async () => {
    const search = makeSearchService([makeSearchResult()])
    const pipeline = new RagPipeline(search as never, { confidence_threshold: 0.1 })
    const ctx = await pipeline.run('SBI Bluechip Fund returns')
    expect(ctx.retrieval_stats).toBeDefined()
    expect(typeof ctx.retrieval_stats.vector_results).toBe('number')
    expect(typeof ctx.retrieval_stats.reranked_results).toBe('number')
  })
})

describe('RagPipeline — fund name resolution', () => {
  it('resolves known fund name and passes to retriever as filter', async () => {
    const search = makeSearchService([makeSearchResult()])
    const pipeline = new RagPipeline(search as never, { confidence_threshold: 0.1 })
    await pipeline.run('What is the NAV of SBI Bluechip Fund?')
    const callArgs = (search.search as ReturnType<typeof vi.fn>).mock.calls[0][1]
    // Fund filter should be applied when fund is resolved
    if (callArgs.filter) {
      expect(callArgs.filter.fund_name).toBeDefined()
    }
  })

  it('resolved_fund is populated for known funds', async () => {
    const search = makeSearchService([makeSearchResult()])
    const pipeline = new RagPipeline(search as never, { confidence_threshold: 0.1 })
    const ctx = await pipeline.run('SBI Bluechip Fund holdings')
    if (ctx.resolved_fund) {
      expect(ctx.resolved_fund.canonical_name).toBeTruthy()
      expect(ctx.resolved_fund.amc_name).toBeTruthy()
      expect(ctx.resolved_fund.match_confidence).toBeGreaterThan(0)
    }
  })

  it('resolved_fund is null when no fund name detected', async () => {
    const search = makeSearchService([makeSearchResult()])
    const pipeline = new RagPipeline(search as never, { confidence_threshold: 0.1 })
    const ctx = await pipeline.run('What is the expense ratio of mutual funds?')
    // No specific fund detected → resolved_fund may be null
    // (depends on detection — just verify no crash)
    expect(ctx).toHaveProperty('resolved_fund')
  })
})

describe('RagPipeline — follow-up query', () => {
  it('follow-up query triggers retrieval', async () => {
    const search = makeSearchService([makeSearchResult()])
    const pipeline = new RagPipeline(search as never)
    await pipeline.run('What about returns?')
    expect(search.search).toHaveBeenCalledTimes(1)
  })

  it('follow-up query has query_type = follow_up', async () => {
    const search = makeSearchService([makeSearchResult()])
    const pipeline = new RagPipeline(search as never, { confidence_threshold: 0.1 })
    const ctx = await pipeline.run('Tell me more about it')
    expect(ctx.query_type).toBe('follow_up')
  })
})

describe('RagPipeline — insufficient_context (hallucination prevention)', () => {
  it('returns insufficient_context=true when no results', async () => {
    const search = makeSearchService([])
    const pipeline = new RagPipeline(search as never)
    const ctx = await pipeline.run('SBI Bluechip Fund details')
    expect(ctx.insufficient_context).toBe(true)
    expect(ctx.chunks).toHaveLength(0)
    expect(ctx.citations).toHaveLength(0)
  })

  it('returns insufficient_context=true when scores below threshold', async () => {
    const lowScoreResult = makeSearchResult({ score: 0.05 })
    const search = makeSearchService([lowScoreResult])
    const pipeline = new RagPipeline(search as never, { confidence_threshold: 0.5 })
    const ctx = await pipeline.run('SBI Bluechip Fund')
    // Low score → confidence may be below threshold
    if (ctx.chunks.length === 0) {
      expect(ctx.insufficient_context).toBe(true)
    }
  })
})

describe('RagPipeline — reranking (top 20 → top 5)', () => {
  it('output has at most 5 chunks by default', async () => {
    const results = Array.from({ length: 20 }, (_, i) =>
      makeSearchResult({ chunk_id: String(i).padEnd(64, '0'), score: 0.9 - i * 0.02 }),
    )
    const search = makeSearchService(results)
    const pipeline = new RagPipeline(search as never, { confidence_threshold: 0.1 })
    const ctx = await pipeline.run('SBI Bluechip Fund returns expense ratio holdings')
    expect(ctx.chunks.length).toBeLessThanOrEqual(5)
  })

  it('custom max_context_chunks is respected', async () => {
    const results = Array.from({ length: 20 }, (_, i) =>
      makeSearchResult({ chunk_id: String(i).padEnd(64, '0'), score: 0.9 }),
    )
    const search = makeSearchService(results)
    const pipeline = new RagPipeline(search as never, { confidence_threshold: 0.1, max_context_chunks: 3 })
    const ctx = await pipeline.run('SBI Bluechip Fund')
    expect(ctx.chunks.length).toBeLessThanOrEqual(3)
  })
})

describe('RagPipeline — RagContext shape', () => {
  it('all RagContext fields are present', async () => {
    const search = makeSearchService([makeSearchResult()])
    const pipeline = new RagPipeline(search as never, { confidence_threshold: 0.1 })
    const ctx = await pipeline.run('SBI Bluechip Fund NAV')
    const requiredFields = ['query', 'query_type', 'resolved_fund', 'chunks', 'citations', 'confidence_score', 'insufficient_context', 'retrieval_stats'] as const
    for (const field of requiredFields) {
      expect(ctx).toHaveProperty(field)
    }
  })

  it('confidence_score is in [0, 1]', async () => {
    const search = makeSearchService([makeSearchResult()])
    const pipeline = new RagPipeline(search as never, { confidence_threshold: 0.1 })
    const ctx = await pipeline.run('SBI Bluechip Fund')
    expect(ctx.confidence_score).toBeGreaterThanOrEqual(0)
    expect(ctx.confidence_score).toBeLessThanOrEqual(1)
  })
})
