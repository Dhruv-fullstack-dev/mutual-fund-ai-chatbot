import { describe, it, expect } from 'vitest'
import { ContextBuilder } from '@/lib/rag/context-builder'
import type { RetrievedChunk, RetrievalStats } from '@/lib/types/rag'

function makeChunk(overrides: Partial<RetrievedChunk> = {}): RetrievedChunk {
  return {
    chunk_id: 'abc'.padEnd(64, '0'),
    content: 'SBI Bluechip Fund invests in top 100 large cap companies.',
    fund_name: 'SBI Bluechip Fund',
    amc_name: 'SBI Funds Management',
    category: 'Equity > Large Cap',
    source_name: 'value_research',
    source_url: 'https://valueresearchonline.com/funds/1/sbi-bluechip',
    source_priority: 1,
    section_type: 'fund_overview',
    section_name: 'Fund Overview',
    last_scraped_date: '2024-01-15T10:00:00.000Z',
    vector_score: 0.85,
    bm25_score: 0.5,
    combined_score: 0.72,
    ...overrides,
  }
}

const DEFAULT_STATS: RetrievalStats = {
  vector_results: 5,
  bm25_results: 5,
  merged_results: 5,
  reranked_results: 3,
}

describe('ContextBuilder — confidence scoring', () => {
  it('confidence_score = mean of chunk combined_scores', () => {
    const builder = new ContextBuilder()
    const chunks = [makeChunk({ combined_score: 0.8 }), makeChunk({ combined_score: 0.6 })]
    const ctx = builder.build({ query: 'test', queryType: 'mutual_fund_query', resolvedFund: null, chunks, retrievalStats: DEFAULT_STATS })
    expect(ctx.confidence_score).toBeCloseTo(0.7, 5)
  })

  it('confidence_score = 0 when no chunks', () => {
    const builder = new ContextBuilder()
    const ctx = builder.build({ query: 'test', queryType: 'mutual_fund_query', resolvedFund: null, chunks: [], retrievalStats: DEFAULT_STATS })
    expect(ctx.confidence_score).toBe(0)
  })

  it('confidence_score with single chunk = that chunk combined_score', () => {
    const builder = new ContextBuilder()
    const ctx = builder.build({ query: 'test', queryType: 'mutual_fund_query', resolvedFund: null, chunks: [makeChunk({ combined_score: 0.92 })], retrievalStats: DEFAULT_STATS })
    expect(ctx.confidence_score).toBeCloseTo(0.92, 5)
  })
})

describe('ContextBuilder — insufficient_context (hallucination prevention)', () => {
  it('insufficient_context = true when confidence < threshold', () => {
    const builder = new ContextBuilder({ confidence_threshold: 0.5 })
    const ctx = builder.build({ query: 'test', queryType: 'mutual_fund_query', resolvedFund: null, chunks: [makeChunk({ combined_score: 0.2 })], retrievalStats: DEFAULT_STATS })
    expect(ctx.insufficient_context).toBe(true)
  })

  it('insufficient_context = false when confidence ≥ threshold', () => {
    const builder = new ContextBuilder({ confidence_threshold: 0.3 })
    const ctx = builder.build({ query: 'test', queryType: 'mutual_fund_query', resolvedFund: null, chunks: [makeChunk({ combined_score: 0.8 })], retrievalStats: DEFAULT_STATS })
    expect(ctx.insufficient_context).toBe(false)
  })

  it('chunks are empty when insufficient_context = true', () => {
    const builder = new ContextBuilder({ confidence_threshold: 0.9 })
    const ctx = builder.build({ query: 'test', queryType: 'mutual_fund_query', resolvedFund: null, chunks: [makeChunk({ combined_score: 0.3 })], retrievalStats: DEFAULT_STATS })
    expect(ctx.insufficient_context).toBe(true)
    expect(ctx.chunks).toHaveLength(0)
  })

  it('citations are empty when insufficient_context = true', () => {
    const builder = new ContextBuilder({ confidence_threshold: 0.9 })
    const ctx = builder.build({ query: 'test', queryType: 'mutual_fund_query', resolvedFund: null, chunks: [makeChunk({ combined_score: 0.3 })], retrievalStats: DEFAULT_STATS })
    expect(ctx.citations).toHaveLength(0)
  })

  it('no chunks and no citations → insufficient_context = true', () => {
    const builder = new ContextBuilder()
    const ctx = builder.build({ query: 'test', queryType: 'mutual_fund_query', resolvedFund: null, chunks: [], retrievalStats: DEFAULT_STATS })
    expect(ctx.insufficient_context).toBe(true)
  })

  it('retrieval_stats is always present even when insufficient', () => {
    const builder = new ContextBuilder({ confidence_threshold: 1.0 })
    const ctx = builder.build({ query: 'test', queryType: 'mutual_fund_query', resolvedFund: null, chunks: [makeChunk({ combined_score: 0.5 })], retrievalStats: DEFAULT_STATS })
    expect(ctx.retrieval_stats).toEqual(DEFAULT_STATS)
  })
})

describe('ContextBuilder — citations', () => {
  it('creates one citation per unique (source_url, section_name) pair', () => {
    const builder = new ContextBuilder({ confidence_threshold: 0.1 })
    const chunks = [
      makeChunk({ chunk_id: 'aaa'.padEnd(64, '0'), source_url: 'https://vr.com/fund1', section_name: 'Fund Overview', combined_score: 0.8 }),
      makeChunk({ chunk_id: 'bbb'.padEnd(64, '0'), source_url: 'https://vr.com/fund1', section_name: 'Fund Overview', combined_score: 0.7 }),  // duplicate
      makeChunk({ chunk_id: 'ccc'.padEnd(64, '0'), source_url: 'https://vr.com/fund1', section_name: 'Returns', combined_score: 0.6 }),
    ]
    const ctx = builder.build({ query: 'test', queryType: 'mutual_fund_query', resolvedFund: null, chunks, retrievalStats: DEFAULT_STATS })
    expect(ctx.citations).toHaveLength(2)  // 2 unique combos
  })

  it('citations contain all required fields', () => {
    const builder = new ContextBuilder({ confidence_threshold: 0.1 })
    const ctx = builder.build({ query: 'test', queryType: 'mutual_fund_query', resolvedFund: null, chunks: [makeChunk()], retrievalStats: DEFAULT_STATS })
    const citation = ctx.citations[0]
    expect(citation).toHaveProperty('fund_name')
    expect(citation).toHaveProperty('source_name')
    expect(citation).toHaveProperty('source_url')
    expect(citation).toHaveProperty('section_name')
    expect(citation).toHaveProperty('last_scraped_date')
  })

  it('citations from value_research appear before morningstar', () => {
    const builder = new ContextBuilder({ confidence_threshold: 0.1 })
    const chunks = [
      makeChunk({ chunk_id: 'mmm'.padEnd(64, '0'), source_name: 'morningstar', source_url: 'https://ms.com/fund1', source_priority: 2, section_name: 'Overview', combined_score: 0.8 }),
      makeChunk({ chunk_id: 'vvv'.padEnd(64, '0'), source_name: 'value_research', source_url: 'https://vr.com/fund1', source_priority: 1, section_name: 'Overview', combined_score: 0.7 }),
    ]
    const ctx = builder.build({ query: 'test', queryType: 'mutual_fund_query', resolvedFund: null, chunks, retrievalStats: DEFAULT_STATS })
    expect(ctx.citations[0].source_name).toBe('value_research')
  })

  it('multi-fund results have separate citations per fund', () => {
    const builder = new ContextBuilder({ confidence_threshold: 0.1 })
    const chunks = [
      makeChunk({ chunk_id: 'sbi'.padEnd(64, '0'), fund_name: 'SBI Bluechip', source_url: 'https://vr.com/sbi', section_name: 'Overview', combined_score: 0.8 }),
      makeChunk({ chunk_id: 'hdfc'.padEnd(64, '0'), fund_name: 'HDFC Top 100', source_url: 'https://vr.com/hdfc', section_name: 'Overview', combined_score: 0.7 }),
    ]
    const ctx = builder.build({ query: 'test', queryType: 'mutual_fund_query', resolvedFund: null, chunks, retrievalStats: DEFAULT_STATS })
    expect(ctx.citations).toHaveLength(2)
    const fundNames = ctx.citations.map(c => c.fund_name)
    expect(fundNames).toContain('SBI Bluechip')
    expect(fundNames).toContain('HDFC Top 100')
  })
})

describe('ContextBuilder — output structure', () => {
  it('returns all required RagContext fields', () => {
    const builder = new ContextBuilder({ confidence_threshold: 0.1 })
    const ctx = builder.build({ query: 'test query', queryType: 'mutual_fund_query', resolvedFund: null, chunks: [makeChunk()], retrievalStats: DEFAULT_STATS })
    expect(ctx).toHaveProperty('query', 'test query')
    expect(ctx).toHaveProperty('query_type', 'mutual_fund_query')
    expect(ctx).toHaveProperty('resolved_fund', null)
    expect(ctx).toHaveProperty('chunks')
    expect(ctx).toHaveProperty('citations')
    expect(ctx).toHaveProperty('confidence_score')
    expect(ctx).toHaveProperty('insufficient_context')
    expect(ctx).toHaveProperty('retrieval_stats')
  })

  it('passes resolved_fund through to output', () => {
    const builder = new ContextBuilder({ confidence_threshold: 0.1 })
    const resolvedFund = { canonical_name: 'SBI Bluechip Fund', amc_name: 'SBI', aliases: [], match_confidence: 0.9 }
    const ctx = builder.build({ query: 'test', queryType: 'mutual_fund_query', resolvedFund, chunks: [makeChunk()], retrievalStats: DEFAULT_STATS })
    expect(ctx.resolved_fund).toEqual(resolvedFund)
  })

  it('passes retrieval_stats through to output', () => {
    const builder = new ContextBuilder({ confidence_threshold: 0.1 })
    const ctx = builder.build({ query: 'test', queryType: 'mutual_fund_query', resolvedFund: null, chunks: [makeChunk()], retrievalStats: DEFAULT_STATS })
    expect(ctx.retrieval_stats).toEqual(DEFAULT_STATS)
  })

  it('chunks in output match input chunks when confidence sufficient', () => {
    const builder = new ContextBuilder({ confidence_threshold: 0.1 })
    const input = [makeChunk({ combined_score: 0.8 }), makeChunk({ combined_score: 0.7, chunk_id: 'bbb'.padEnd(64, '0') })]
    const ctx = builder.build({ query: 'test', queryType: 'mutual_fund_query', resolvedFund: null, chunks: input, retrievalStats: DEFAULT_STATS })
    expect(ctx.chunks).toHaveLength(2)
  })
})

describe('ContextBuilder — query_type passthrough', () => {
  it.each(['mutual_fund_query', 'follow_up'] as const)('passes query_type "%s" through', (qType) => {
    const builder = new ContextBuilder({ confidence_threshold: 0.1 })
    const ctx = builder.build({ query: 'test', queryType: qType, resolvedFund: null, chunks: [makeChunk()], retrievalStats: DEFAULT_STATS })
    expect(ctx.query_type).toBe(qType)
  })
})
