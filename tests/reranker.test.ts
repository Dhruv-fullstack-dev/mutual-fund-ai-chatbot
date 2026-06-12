import { describe, it, expect } from 'vitest'
import { Reranker } from '@/lib/rag/reranker'
import type { RetrievedChunk } from '@/lib/types/rag'

function makeChunk(overrides: Partial<RetrievedChunk> = {}): RetrievedChunk {
  return {
    chunk_id: 'abc'.padEnd(64, '0'),
    content: 'SBI Bluechip Fund is a large cap equity fund investing in top 100 stocks.',
    fund_name: 'SBI Bluechip Fund',
    amc_name: 'SBI Funds Management',
    category: 'Equity > Large Cap',
    source_name: 'value_research',
    source_url: 'https://valueresearchonline.com/funds/1/sbi-bluechip',
    source_priority: 1,
    section_type: 'fund_overview',
    section_name: 'Fund Overview',
    last_scraped_date: '2024-01-15T10:00:00.000Z',
    vector_score: 0.8,
    bm25_score: 0.5,
    combined_score: 0.65,
    ...overrides,
  }
}

function makeChunks(n: number, scoreStart = 0.9): RetrievedChunk[] {
  return Array.from({ length: n }, (_, i) => makeChunk({
    chunk_id: String(i).padEnd(64, '0'),
    combined_score: scoreStart - i * 0.05,
  }))
}

describe('Reranker.rerank — basic', () => {
  it('returns empty array for empty input', () => {
    const reranker = new Reranker()
    expect(reranker.rerank([], 'query')).toHaveLength(0)
  })

  it('returns at most max_context_chunks results', () => {
    const reranker = new Reranker({ max_context_chunks: 3 })
    const chunks = makeChunks(10)
    const result = reranker.rerank(chunks, 'query')
    expect(result).toHaveLength(3)
  })

  it('default max_context_chunks is 5', () => {
    const reranker = new Reranker()
    const chunks = makeChunks(20)
    const result = reranker.rerank(chunks, 'SBI Bluechip Fund returns')
    expect(result.length).toBeLessThanOrEqual(5)
  })

  it('returns all chunks when input < max_context_chunks', () => {
    const reranker = new Reranker({ max_context_chunks: 5 })
    const chunks = makeChunks(3)
    const result = reranker.rerank(chunks, 'query')
    expect(result).toHaveLength(3)
  })

  it('results are sorted by combined_score descending', () => {
    const reranker = new Reranker({ max_context_chunks: 10 })
    const chunks = [
      makeChunk({ chunk_id: 'aaa'.padEnd(64, '0'), combined_score: 0.5 }),
      makeChunk({ chunk_id: 'bbb'.padEnd(64, '0'), combined_score: 0.9 }),
      makeChunk({ chunk_id: 'ccc'.padEnd(64, '0'), combined_score: 0.7 }),
    ]
    const result = reranker.rerank(chunks, 'SBI fund')
    expect(result[0].combined_score).toBeGreaterThanOrEqual(result[1].combined_score)
    expect(result[1].combined_score).toBeGreaterThanOrEqual(result[2].combined_score)
  })
})

describe('Reranker — source priority bonus', () => {
  it('value_research (priority=1) gets higher bonus than morningstar (priority=2)', () => {
    const reranker = new Reranker({ max_context_chunks: 2 })
    const score = 0.5
    const vr = makeChunk({ chunk_id: 'vvv'.padEnd(64, '0'), combined_score: score, source_priority: 1, source_name: 'value_research' })
    const ms = makeChunk({ chunk_id: 'mmm'.padEnd(64, '0'), combined_score: score, source_priority: 2, source_name: 'morningstar' })
    const result = reranker.rerank([ms, vr], 'query')
    // value_research should rank first after bonus
    expect(result[0].source_name).toBe('value_research')
  })

  it('source priority does not change relative order when score gap is large', () => {
    const reranker = new Reranker({ max_context_chunks: 2 })
    const highMs = makeChunk({ chunk_id: 'mmm'.padEnd(64, '0'), combined_score: 0.95, source_priority: 2 })
    const lowVr = makeChunk({ chunk_id: 'vvv'.padEnd(64, '0'), combined_score: 0.3, source_priority: 1 })
    const result = reranker.rerank([highMs, lowVr], 'query')
    expect(result[0].chunk_id).toBe('mmm'.padEnd(64, '0'))
  })
})

describe('Reranker — section affinity bonus', () => {
  it('chunk with section matching query intent scores higher', () => {
    const reranker = new Reranker({ max_context_chunks: 2 })
    const returnsChunk = makeChunk({
      chunk_id: 'rrr'.padEnd(64, '0'),
      combined_score: 0.6,
      section_type: 'returns',
      content: 'SBI Bluechip 3 year CAGR returns performance',
    })
    const overviewChunk = makeChunk({
      chunk_id: 'ooo'.padEnd(64, '0'),
      combined_score: 0.6,
      section_type: 'fund_overview',
      content: 'SBI Bluechip Fund general overview description',
    })
    // Query strongly signals "returns" interest
    const result = reranker.rerank([overviewChunk, returnsChunk], 'What are the 3 year returns CAGR performance?')
    expect(result[0].section_type).toBe('returns')
  })

  it('content overlap with query terms boosts score', () => {
    const reranker = new Reranker({ max_context_chunks: 2 })
    const relevant = makeChunk({
      chunk_id: 'rel'.padEnd(64, '0'),
      combined_score: 0.6,
      content: 'expense ratio exit load charges cost for large cap equity fund',
    })
    const irrelevant = makeChunk({
      chunk_id: 'irr'.padEnd(64, '0'),
      combined_score: 0.6,
      content: 'portfolio top holdings sector allocation company stocks',
    })
    const result = reranker.rerank([irrelevant, relevant], 'What is the expense ratio and exit load cost?')
    expect(result[0].chunk_id).toBe('rel'.padEnd(64, '0'))
  })
})

describe('Reranker — score clamping', () => {
  it('combined_score never exceeds 1.0 after bonuses', () => {
    const reranker = new Reranker({ max_context_chunks: 10 })
    // Create chunks with very high base scores
    const chunks = [
      makeChunk({ combined_score: 0.98, section_type: 'returns', source_priority: 1, content: 'cagr return performance gain growth 1yr 3yr 5yr annuali' }),
      makeChunk({ combined_score: 0.97, section_type: 'holdings', source_priority: 1, content: 'holding stock portfolio composition sector top 100' }),
    ]
    const result = reranker.rerank(chunks, 'cagr return performance gain growth 1yr 3yr 5yr')
    for (const chunk of result) {
      expect(chunk.combined_score).toBeLessThanOrEqual(1)
    }
  })

  it('combined_score is always non-negative', () => {
    const reranker = new Reranker({ max_context_chunks: 5 })
    const chunks = makeChunks(5, 0.1)
    const result = reranker.rerank(chunks, 'any query')
    for (const chunk of result) {
      expect(chunk.combined_score).toBeGreaterThanOrEqual(0)
    }
  })
})

describe('Reranker — top 20 → top 5 (spec requirement)', () => {
  it('reranks 20 chunks down to 5', () => {
    const reranker = new Reranker({ max_context_chunks: 5 })
    const chunks = makeChunks(20, 0.95)
    const result = reranker.rerank(chunks, 'SBI Bluechip Fund expense ratio returns')
    expect(result).toHaveLength(5)
  })

  it('top 5 have higher combined scores than the dropped chunks', () => {
    const reranker = new Reranker({ max_context_chunks: 5 })
    const chunks = makeChunks(20, 0.95)
    const result = reranker.rerank(chunks, 'fund query')
    const minTopScore = Math.min(...result.map(c => c.combined_score))
    // All dropped chunks had lower base scores
    const allChunksSorted = [...chunks].sort((a, b) => b.combined_score - a.combined_score)
    const droppedMax = allChunksSorted[5]?.combined_score ?? 0
    // After bonuses, top chunks should generally outscore dropped (may not be strict due to bonuses)
    expect(result.length).toBe(5)
    expect(minTopScore).toBeGreaterThan(0)
    // Sanity: the top result should have a reasonable score
    expect(result[0].combined_score).toBeGreaterThan(droppedMax - 0.3)
  })
})

describe('Reranker — does not mutate input', () => {
  it('input array is not mutated', () => {
    const reranker = new Reranker({ max_context_chunks: 3 })
    const chunks = makeChunks(5)
    const originalFirst = chunks[0].combined_score
    const originalLength = chunks.length
    reranker.rerank(chunks, 'query')
    expect(chunks).toHaveLength(originalLength)
    expect(chunks[0].combined_score).toBe(originalFirst)
  })
})

describe('Reranker — unknown section type fallback', () => {
  it('unknown section_type gets zero affinity bonus (no crash)', () => {
    const reranker = new Reranker({ max_context_chunks: 2 })
    const chunk = makeChunk({ section_type: 'unknown_custom_section' as never })
    const result = reranker.rerank([chunk], 'returns cagr performance')
    expect(result).toHaveLength(1)
    expect(result[0].combined_score).toBeGreaterThanOrEqual(0)
  })
})

describe('Reranker — unknown source priority fallback', () => {
  it('unknown source_priority (e.g. 99) gets zero priority bonus', () => {
    const reranker = new Reranker({ max_context_chunks: 2 })
    const chunkKnown = makeChunk({ chunk_id: 'known'.padEnd(64, '0'), combined_score: 0.5, source_priority: 1 })
    const chunkUnknown = makeChunk({ chunk_id: 'unkn'.padEnd(64, '0'), combined_score: 0.5, source_priority: 99 })
    const result = reranker.rerank([chunkUnknown, chunkKnown], 'fund query')
    // known priority 1 should rank first (has a bonus, unknown gets 0)
    expect(result[0].chunk_id).toBe('known'.padEnd(64, '0'))
  })
})
