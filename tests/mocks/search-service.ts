import { vi } from 'vitest'
import type { SearchResult, QdrantPointPayload } from '@/lib/types/embedding'

export function makeSearchResult(overrides: {
  score?: number
  chunk_id?: string
  payload?: Partial<QdrantPointPayload>
} = {}): SearchResult {
  return {
    chunk_id: (overrides.chunk_id ?? 'chunk001').padEnd(64, '0'),
    score: overrides.score ?? 0.88,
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
      char_count: 350,
      content:
        'SBI Bluechip Fund is a large cap equity fund. Expense ratio: 0.80%. 3Y CAGR: 18.5%. Managed by SBI Funds Management.',
      structured_data: {},
      ...overrides.payload,
    },
  }
}

export function makeSearchService(results: SearchResult[] = [makeSearchResult()]): { search: ReturnType<typeof vi.fn> } {
  return { search: vi.fn().mockResolvedValue(results) }
}
