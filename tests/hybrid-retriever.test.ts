import { describe, it, expect, vi, beforeEach } from 'vitest'
import { HybridRetriever } from '@/lib/rag/hybrid-retriever'
import type { SearchResult } from '@/lib/types/embedding'

const FAKE_VECTOR = Array.from({ length: 768 }, () => 0.1)

function makeSearchResult(overrides: Partial<SearchResult['payload']> & { score?: number; chunk_id?: string } = {}): SearchResult {
  const { score = 0.8, chunk_id = 'abc'.padEnd(64, '0'), ...payload } = overrides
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
      char_count: 200,
      content: 'SBI Bluechip Fund is a large cap equity fund. It invests in top 100 companies by market capitalisation.',
      structured_data: {},
      ...payload,
    },
  }
}

function makeSearch(results: SearchResult[] = []) {
  return { search: vi.fn().mockResolvedValue(results) }
}

beforeEach(() => vi.clearAllMocks())

describe('HybridRetriever.retrieve — basic flow', () => {
  it('returns empty array when vector search returns nothing', async () => {
    const search = makeSearch([])
    const retriever = new HybridRetriever(search as never)
    const result = await retriever.retrieve('any query')
    expect(result).toHaveLength(0)
  })

  it('maps vector results to RetrievedChunk shape', async () => {
    const search = makeSearch([makeSearchResult()])
    const retriever = new HybridRetriever(search as never)
    const chunks = await retriever.retrieve('SBI Bluechip Fund returns')
    expect(chunks).toHaveLength(1)
    expect(chunks[0].fund_name).toBe('SBI Bluechip Fund')
    expect(chunks[0].content).toBeTruthy()
    expect(chunks[0].vector_score).toBe(0.8)
    expect(chunks[0].bm25_score).toBeGreaterThanOrEqual(0)
    expect(chunks[0].combined_score).toBeGreaterThan(0)
  })

  it('calls search.search with the query', async () => {
    const search = makeSearch([])
    const retriever = new HybridRetriever(search as never)
    await retriever.retrieve('SBI Bluechip Fund')
    expect(search.search).toHaveBeenCalledWith('SBI Bluechip Fund', expect.anything())
  })
})

describe('HybridRetriever — fund filter', () => {
  it('passes fund_name filter when fundFilter provided', async () => {
    const search = makeSearch([])
    const retriever = new HybridRetriever(search as never)
    await retriever.retrieve('returns', 'SBI Bluechip Fund')
    expect(search.search).toHaveBeenCalledWith(
      'returns',
      expect.objectContaining({ filter: { fund_name: 'SBI Bluechip Fund' } }),
    )
  })

  it('does not include filter when no fundFilter provided', async () => {
    const search = makeSearch([])
    const retriever = new HybridRetriever(search as never)
    await retriever.retrieve('mutual fund returns')
    const callArgs = (search.search as ReturnType<typeof vi.fn>).mock.calls[0][1]
    expect(callArgs.filter).toBeUndefined()
  })
})

describe('HybridRetriever — combined scoring', () => {
  it('combined_score = 0.7 × vector_score + 0.3 × bm25_normalized (default weights)', async () => {
    // Single result: BM25 normalizes to 1.0 (max = only doc)
    const search = makeSearch([makeSearchResult({ score: 0.8 })])
    const retriever = new HybridRetriever(search as never, { vector_weight: 0.7, bm25_weight: 0.3 })
    const chunks = await retriever.retrieve('SBI Bluechip Fund')
    // combined ≈ 0.7 × 0.8 + 0.3 × 1.0 (BM25 = 1 since only one doc and query matches)
    expect(chunks[0].combined_score).toBeGreaterThan(0.5)
    expect(chunks[0].combined_score).toBeLessThanOrEqual(1)
  })

  it('vector_score and bm25_score are both present and non-negative', async () => {
    const search = makeSearch([makeSearchResult()])
    const retriever = new HybridRetriever(search as never)
    const chunks = await retriever.retrieve('SBI large cap fund')
    expect(chunks[0].vector_score).toBeGreaterThanOrEqual(0)
    expect(chunks[0].bm25_score).toBeGreaterThanOrEqual(0)
  })

  it('custom weights change combined score proportionally', async () => {
    const result = makeSearchResult({ score: 0.6 })
    const highVector = new HybridRetriever(makeSearch([result]) as never, { vector_weight: 0.9, bm25_weight: 0.1 })
    const highBm25 = new HybridRetriever(makeSearch([result]) as never, { vector_weight: 0.1, bm25_weight: 0.9 })

    const [chunkHV] = await highVector.retrieve('SBI Bluechip returns')
    const [chunkHB] = await highBm25.retrieve('SBI Bluechip returns')

    // Different weights → different combined scores for same underlying vector score
    expect(chunkHV.combined_score).not.toBeCloseTo(chunkHB.combined_score, 2)
  })
})

describe('HybridRetriever — source priority ordering', () => {
  it('sorts by combined_score descending', async () => {
    const results = [
      makeSearchResult({ chunk_id: 'aaa'.padEnd(64, '0'), score: 0.5 }),
      makeSearchResult({ chunk_id: 'bbb'.padEnd(64, '0'), score: 0.9 }),
      makeSearchResult({ chunk_id: 'ccc'.padEnd(64, '0'), score: 0.7 }),
    ]
    const search = makeSearch(results)
    const retriever = new HybridRetriever(search as never)
    const chunks = await retriever.retrieve('SBI fund')
    expect(chunks[0].vector_score).toBeGreaterThanOrEqual(chunks[1].vector_score)
    expect(chunks[1].vector_score).toBeGreaterThanOrEqual(chunks[2].vector_score)
  })

  it('value_research (priority=1) wins tiebreak over morningstar (priority=2)', async () => {
    const score = 0.8
    const vr = makeSearchResult({ chunk_id: 'vvv'.padEnd(64, '0'), score, source_priority: 1, source_name: 'value_research', content: 'SBI Bluechip large cap fund equity India top 100' })
    const ms = makeSearchResult({ chunk_id: 'mmm'.padEnd(64, '0'), score, source_priority: 2, source_name: 'morningstar', content: 'SBI Bluechip large cap fund equity India top 100' })
    const search = makeSearch([ms, vr])  // morningstar first in input
    const retriever = new HybridRetriever(search as never)
    const chunks = await retriever.retrieve('SBI large cap fund equity')
    // value_research should rank first when scores are equal
    const vrIdx = chunks.findIndex(c => c.source_name === 'value_research')
    const msIdx = chunks.findIndex(c => c.source_name === 'morningstar')
    expect(vrIdx).toBeLessThanOrEqual(msIdx)
  })
})

describe('HybridRetriever — BM25 keyword boost', () => {
  it('chunk with keyword match gets higher bm25_score than chunk without', async () => {
    const withKeyword = makeSearchResult({
      chunk_id: 'aaa'.padEnd(64, '0'),
      score: 0.7,
      content: 'expense ratio is 1.05% for this large cap fund',
    })
    const withoutKeyword = makeSearchResult({
      chunk_id: 'bbb'.padEnd(64, '0'),
      score: 0.7,
      content: 'This is a diversified equity scheme investing in top 100 companies',
    })
    const search = makeSearch([withKeyword, withoutKeyword])
    const retriever = new HybridRetriever(search as never)
    const chunks = await retriever.retrieve('expense ratio large cap fund')
    const ratioChunk = chunks.find(c => c.content.includes('expense ratio'))!
    const otherChunk = chunks.find(c => !c.content.includes('expense'))!
    expect(ratioChunk.bm25_score).toBeGreaterThan(otherChunk.bm25_score)
  })

  it('passes max_retrieve limit to vector search', async () => {
    const search = makeSearch([])
    const retriever = new HybridRetriever(search as never, { max_retrieve: 5 })
    await retriever.retrieve('fund query')
    expect(search.search).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ limit: 5 }))
  })
})

describe('HybridRetriever — output shape', () => {
  it('every chunk has all required RetrievedChunk fields', async () => {
    const search = makeSearch([makeSearchResult()])
    const retriever = new HybridRetriever(search as never)
    const [chunk] = await retriever.retrieve('query')
    const required = ['chunk_id', 'content', 'fund_name', 'amc_name', 'category', 'source_name', 'source_url', 'source_priority', 'section_type', 'section_name', 'last_scraped_date', 'vector_score', 'bm25_score', 'combined_score'] as const
    for (const field of required) {
      expect(chunk).toHaveProperty(field)
    }
  })
})
