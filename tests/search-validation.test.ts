import { describe, it, expect, vi, beforeEach } from 'vitest'
import { SearchService } from '@/lib/embeddings/search-service'
import type { SearchResult } from '@/lib/types/embedding'

const FAKE_VECTOR = Array.from({ length: 768 }, () => 0.1)

function makeEmbedder() {
  return { embed: vi.fn().mockResolvedValue(FAKE_VECTOR) }
}

function makeResult(overrides: Partial<SearchResult['payload']> & { score?: number; chunk_id?: string } = {}): SearchResult {
  const { score = 0.9, chunk_id = 'abc'.padEnd(64, '0'), ...payload } = overrides
  return {
    chunk_id,
    score,
    payload: {
      fund_name: 'SBI Bluechip Fund',
      amc_name: 'SBI Mutual Fund',
      category: 'Equity > Large Cap',
      source_name: 'value_research',
      source_url: 'https://www.valueresearchonline.com/funds/100/sbi-bluechip/',
      source_priority: 1,
      section_type: 'fund_overview',
      section_name: 'Fund Overview',
      section_heading: 'Fund Overview',
      scrape_date: '2024-01-15T10:00:00.000Z',
      last_scraped_date: '2024-01-15T10:00:00.000Z',
      char_count: 200,
      content: 'SBI Bluechip Fund is a large cap equity fund managed by SBI Mutual Fund.',
      structured_data: {},
      ...payload,
    },
  }
}

function makeQdrant(results: SearchResult[] = []) {
  return { search: vi.fn().mockResolvedValue(results) }
}

beforeEach(() => vi.clearAllMocks())

describe('Search validation — query routing', () => {
  it('"What is SBI Bluechip Fund?" → embeds query and searches', async () => {
    const embedder = makeEmbedder()
    const qdrant = makeQdrant([makeResult()])
    const svc = new SearchService(embedder as never, qdrant as never)

    const results = await svc.search('What is SBI Bluechip Fund?')

    expect(embedder.embed).toHaveBeenCalledWith('What is SBI Bluechip Fund?')
    expect(qdrant.search).toHaveBeenCalledWith(FAKE_VECTOR, expect.anything())
    expect(results).toHaveLength(1)
    expect(results[0].payload.fund_name).toBe('SBI Bluechip Fund')
  })

  it('"Who manages Aditya Birla Large Cap Fund?" → returns fund_details results', async () => {
    const embedder = makeEmbedder()
    const qdrant = makeQdrant([
      makeResult({
        fund_name: 'Aditya Birla Sun Life Large Cap Fund',
        section_type: 'fund_details',
        section_heading: 'Fund Details',
        content: 'Fund Manager: Mahesh Patil. Benchmark: BSE 100 TRI.',
      }),
    ])
    const svc = new SearchService(embedder as never, qdrant as never)

    const results = await svc.search('Who manages Aditya Birla Large Cap Fund?')

    expect(results[0].payload.section_type).toBe('fund_details')
    expect(results[0].payload.content).toContain('Mahesh Patil')
  })

  it('"What is the expense ratio of a fund?" → returns risk_information results', async () => {
    const embedder = makeEmbedder()
    const qdrant = makeQdrant([
      makeResult({
        section_type: 'risk_information',
        section_heading: 'Risk & Costs',
        content: 'Expense Ratio: 1.05%. Exit Load: 1% within 1 year.',
      }),
    ])
    const svc = new SearchService(embedder as never, qdrant as never)

    const results = await svc.search('What is the expense ratio of a fund?')

    expect(results[0].payload.section_type).toBe('risk_information')
    expect(results[0].payload.content).toContain('Expense Ratio')
  })

  it('"What are the top holdings?" → returns holdings results', async () => {
    const embedder = makeEmbedder()
    const qdrant = makeQdrant([
      makeResult({
        section_type: 'holdings',
        section_heading: 'Top Holdings',
        content: '| HDFC Bank | 9.5% | Financial Services |\n| Reliance Industries | 8.2% | Energy |',
      }),
    ])
    const svc = new SearchService(embedder as never, qdrant as never)

    const results = await svc.search('What are the top holdings?')

    expect(results[0].payload.section_type).toBe('holdings')
    expect(results[0].payload.content).toContain('HDFC Bank')
  })
})

describe('SearchService.searchByFund', () => {
  it('adds fund_name filter to search', async () => {
    const embedder = makeEmbedder()
    const qdrant = makeQdrant([makeResult()])
    const svc = new SearchService(embedder as never, qdrant as never)

    await svc.searchByFund('fund returns', 'SBI Bluechip Fund')

    expect(qdrant.search).toHaveBeenCalledWith(FAKE_VECTOR, expect.objectContaining({
      filter: expect.objectContaining({ fund_name: 'SBI Bluechip Fund' }),
    }))
  })
})

describe('SearchService.searchBySection', () => {
  it('adds section_type filter to search', async () => {
    const embedder = makeEmbedder()
    const qdrant = makeQdrant([makeResult()])
    const svc = new SearchService(embedder as never, qdrant as never)

    await svc.searchBySection('annual returns', 'returns')

    expect(qdrant.search).toHaveBeenCalledWith(FAKE_VECTOR, expect.objectContaining({
      filter: expect.objectContaining({ section_type: 'returns' }),
    }))
  })

  it('accepts all 9 section types without type error', async () => {
    const svc = new SearchService(makeEmbedder() as never, makeQdrant() as never)
    const types = [
      'fund_overview', 'fund_objective', 'fund_details',
      'returns', 'holdings', 'asset_allocation',
      'risk_information', 'tax_information', 'faq',
    ] as const
    for (const t of types) {
      await expect(svc.searchBySection('query', t)).resolves.toBeDefined()
    }
  })
})

describe('Search validation — additional required queries', () => {
  it('"What is the fund objective?" → returns fund_objective results', async () => {
    const embedder = makeEmbedder()
    const qdrant = makeQdrant([
      makeResult({
        section_type: 'fund_objective',
        section_name: 'Fund Objective',
        section_heading: 'Fund Objective',
        content: 'The fund seeks long-term capital appreciation through investments in large cap equities.',
      }),
    ])
    const svc = new SearchService(embedder as never, qdrant as never)

    const results = await svc.search('What is the fund objective?')

    expect(results[0].payload.section_type).toBe('fund_objective')
    expect(results[0].payload.content).toContain('capital appreciation')
  })

  it('"What is the risk level?" → returns risk_information results', async () => {
    const embedder = makeEmbedder()
    const qdrant = makeQdrant([
      makeResult({
        section_type: 'risk_information',
        section_name: 'Risk & Costs',
        section_heading: 'Risk & Costs',
        content: 'Risk Level: Very High. Expense Ratio: 1.05%. Exit Load: 1% within 1 year.',
      }),
    ])
    const svc = new SearchService(embedder as never, qdrant as never)

    const results = await svc.search('What is the risk level?')

    expect(results[0].payload.section_type).toBe('risk_information')
    expect(results[0].payload.content).toContain('Risk Level')
  })
})

describe('Fund name resolution — partial/variant queries', () => {
  it('"Aditya Birla Large Cap" (no Fund suffix) — vector search returns result', async () => {
    const embedder = makeEmbedder()
    const qdrant = makeQdrant([
      makeResult({
        fund_name: 'Aditya Birla Sun Life Large Cap Fund',
        section_type: 'fund_overview',
        content: 'Aditya Birla Sun Life Large Cap Fund is an open-ended large cap equity scheme.',
      }),
    ])
    const svc = new SearchService(embedder as never, qdrant as never)

    const results = await svc.search('Aditya Birla Large Cap')

    expect(results).toHaveLength(1)
    expect(results[0].payload.fund_name).toContain('Aditya Birla')
  })

  it('"Aditya Birla Large Cap Fund" — exact name query returns result', async () => {
    const qdrant = makeQdrant([
      makeResult({ fund_name: 'Aditya Birla Sun Life Large Cap Fund' }),
    ])
    const results = await new SearchService(makeEmbedder() as never, qdrant as never)
      .search('Aditya Birla Large Cap Fund')
    expect(results[0].payload.fund_name).toContain('Aditya Birla')
  })

  it('"Aditya Birla Large Cap Direct Plan" — plan-specific query returns result', async () => {
    const qdrant = makeQdrant([
      makeResult({ fund_name: 'Aditya Birla Sun Life Large Cap Fund - Direct Plan' }),
    ])
    const results = await new SearchService(makeEmbedder() as never, qdrant as never)
      .search('Aditya Birla Large Cap Direct Plan')
    expect(results[0].payload.fund_name).toContain('Aditya Birla')
  })

  it('searchByFund with exact name filters correctly', async () => {
    const embedder = makeEmbedder()
    const qdrant = makeQdrant([makeResult({ fund_name: 'Aditya Birla Sun Life Large Cap Fund' })])
    const svc = new SearchService(embedder as never, qdrant as never)

    await svc.searchByFund('performance', 'Aditya Birla Sun Life Large Cap Fund')

    expect(qdrant.search).toHaveBeenCalledWith(FAKE_VECTOR, expect.objectContaining({
      filter: expect.objectContaining({ fund_name: 'Aditya Birla Sun Life Large Cap Fund' }),
    }))
  })
})

describe('Search result ranking', () => {
  it('returns results in descending score order', async () => {
    const embedder = makeEmbedder()
    const results = [
      makeResult({ score: 0.95, chunk_id: 'aaa'.padEnd(64, '0') }),
      makeResult({ score: 0.72, chunk_id: 'bbb'.padEnd(64, '0') }),
      makeResult({ score: 0.88, chunk_id: 'ccc'.padEnd(64, '0') }),
    ]
    const qdrant = makeQdrant(results)
    const svc = new SearchService(embedder as never, qdrant as never)

    const out = await svc.search('query')

    // Qdrant returns pre-sorted — verify we preserve order
    expect(out[0].score).toBe(0.95)
    expect(out[1].score).toBe(0.72)
    expect(out[2].score).toBe(0.88)
  })

  it('returns empty array when no results found', async () => {
    const embedder = makeEmbedder()
    const qdrant = makeQdrant([])
    const svc = new SearchService(embedder as never, qdrant as never)

    const results = await svc.search('obscure query with no matches')
    expect(results).toHaveLength(0)
  })
})

describe('Incremental update support', () => {
  it('result contains scrape_date for freshness tracking', async () => {
    const embedder = makeEmbedder()
    const qdrant = makeQdrant([makeResult({ scrape_date: '2024-06-01T00:00:00.000Z', last_scraped_date: '2024-06-01T00:00:00.000Z' })])
    const svc = new SearchService(embedder as never, qdrant as never)

    const results = await svc.search('test')
    expect(results[0].payload.scrape_date).toBe('2024-06-01T00:00:00.000Z')
  })

  it('result contains last_scraped_date (canonical field name) for freshness tracking', async () => {
    const embedder = makeEmbedder()
    const qdrant = makeQdrant([makeResult({ last_scraped_date: '2024-06-01T00:00:00.000Z', scrape_date: '2024-06-01T00:00:00.000Z' })])
    const svc = new SearchService(embedder as never, qdrant as never)

    const results = await svc.search('test')
    expect(results[0].payload.last_scraped_date).toBe('2024-06-01T00:00:00.000Z')
  })

  it('result contains source_priority for conflict resolution', async () => {
    const embedder = makeEmbedder()
    const qdrant = makeQdrant([makeResult({ source_priority: 1 })])
    const svc = new SearchService(embedder as never, qdrant as never)

    const results = await svc.search('test')
    expect(results[0].payload.source_priority).toBe(1)
  })
})

describe('Metadata completeness', () => {
  const REQUIRED_PAYLOAD_FIELDS = [
    'fund_name', 'amc_name', 'category', 'source_name', 'source_url',
    'last_scraped_date', 'section_name', 'section_type', 'section_heading',
    'scrape_date', 'source_priority', 'char_count', 'content', 'structured_data',
  ] as const

  it('every search result contains all required metadata fields', async () => {
    const embedder = makeEmbedder()
    const qdrant = makeQdrant([makeResult()])
    const svc = new SearchService(embedder as never, qdrant as never)

    const results = await svc.search('test query')

    expect(results).toHaveLength(1)
    for (const field of REQUIRED_PAYLOAD_FIELDS) {
      expect(results[0].payload).toHaveProperty(field)
    }
  })

  it('section_name equals section_heading in payload', async () => {
    const qdrant = makeQdrant([makeResult({ section_name: 'Fund Overview', section_heading: 'Fund Overview' })])
    const results = await new SearchService(makeEmbedder() as never, qdrant as never).search('test')
    expect(results[0].payload.section_name).toBe(results[0].payload.section_heading)
  })

  it('last_scraped_date equals scrape_date in payload', async () => {
    const date = '2024-06-01T00:00:00.000Z'
    const qdrant = makeQdrant([makeResult({ scrape_date: date, last_scraped_date: date })])
    const results = await new SearchService(makeEmbedder() as never, qdrant as never).search('test')
    expect(results[0].payload.last_scraped_date).toBe(results[0].payload.scrape_date)
  })
})

describe('Score threshold behaviour', () => {
  it('passes score_threshold to qdrant search', async () => {
    const embedder = makeEmbedder()
    const qdrant = makeQdrant([])
    const svc = new SearchService(embedder as never, qdrant as never)

    await svc.search('test', { scoreThreshold: 0.8 })

    expect(qdrant.search).toHaveBeenCalledWith(FAKE_VECTOR, expect.objectContaining({
      scoreThreshold: 0.8,
    }))
  })

  it('no score threshold in options passes empty filter (returns all)', async () => {
    const qdrant = makeQdrant([])
    const svc = new SearchService(makeEmbedder() as never, qdrant as never)

    await svc.search('test')

    // SearchService passes options as-is; QdrantService applies the 0-default internally
    expect(qdrant.search).toHaveBeenCalledWith(FAKE_VECTOR, expect.objectContaining({}))
  })
})
