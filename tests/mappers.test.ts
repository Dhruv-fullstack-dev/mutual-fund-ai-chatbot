import { describe, it, expect } from 'vitest'
import { readFileSync } from 'fs'
import path from 'path'
import { extractValueResearch } from '@/lib/scrapers/value-research/extractor'
import { extractMorningstar } from '@/lib/scrapers/morningstar/extractor'
import { mapValueResearchToCanonical } from '@/lib/mappers/value-research-mapper'
import { mapMorningstarToCanonical } from '@/lib/mappers/morningstar-mapper'
import type { RawFundData } from '@/lib/types/scraper'

const FIXTURES = path.join(__dirname, 'fixtures')

function makeRawFundData(html: string, sourceName: 'value_research' | 'morningstar'): RawFundData {
  const extracted =
    sourceName === 'value_research'
      ? extractValueResearch(html)
      : extractMorningstar(html)
  return {
    url: `https://example.com/funds/test-fund/`,
    source_name: sourceName,
    scraped_at: new Date().toISOString(),
    content_hash: 'test-hash',
    http_status: 200,
    extracted,
  }
}

describe('Value Research mapper', () => {
  const html = readFileSync(path.join(FIXTURES, 'value-research-fund.html'), 'utf8')
  const raw = makeRawFundData(html, 'value_research')
  const canonical = mapValueResearchToCanonical(raw)

  it('sets source_name to value_research', () => {
    expect(canonical.source_name).toBe('value_research')
  })

  it('sets source_url from raw url', () => {
    expect(canonical.source_url).toBe(raw.url)
  })

  it('parses expense ratio as number', () => {
    expect(canonical.expense_ratio).toBe(0.85)
  })

  it('parses nav as number', () => {
    expect(canonical.nav).toBeTypeOf('number')
    expect(canonical.nav).toBeGreaterThan(0)
  })

  it('parses return_1y as number', () => {
    expect(canonical.return_1y).toBe(18.5)
  })

  it('parses launch_date in ISO format', () => {
    if (canonical.launch_date) {
      expect(canonical.launch_date).toMatch(/^\d{4}-\d{2}-\d{2}$/)
    }
  })

  it('maps top holdings array', () => {
    expect(canonical.top_holdings.length).toBeGreaterThan(0)
    expect(canonical.top_holdings[0]).toMatchObject({
      name: expect.any(String),
      percentage: expect.any(Number),
    })
  })

  it('maps asset_allocation with number or null values', () => {
    const aa = canonical.asset_allocation
    const allNullOrNumber = Object.values(aa).every(v => v === null || typeof v === 'number')
    expect(allNullOrNumber).toBe(true)
  })

  it('includes schema_version', () => {
    expect(canonical.schema_version).toBeTruthy()
  })

  it('fund_name is never empty string', () => {
    expect(canonical.fund_name.length).toBeGreaterThan(0)
  })
})

describe('Morningstar mapper', () => {
  const html = readFileSync(path.join(FIXTURES, 'morningstar-fund.html'), 'utf8')
  const raw = makeRawFundData(html, 'morningstar')
  const canonical = mapMorningstarToCanonical(raw)

  it('sets source_name to morningstar', () => {
    expect(canonical.source_name).toBe('morningstar')
  })

  it('parses return_1y as number', () => {
    expect(canonical.return_1y).toBe(22.4)
  })

  it('maps top holdings with sectors', () => {
    expect(canonical.top_holdings.length).toBeGreaterThan(0)
    const hasSector = canonical.top_holdings.some(h => h.sector !== null)
    expect(hasSector).toBe(true)
  })

  it('parses launch_date in ISO format', () => {
    if (canonical.launch_date) {
      expect(canonical.launch_date).toMatch(/^\d{4}-\d{2}-\d{2}$/)
    }
  })

  it('maps sector_allocation', () => {
    expect(canonical.sector_allocation.length).toBeGreaterThan(0)
  })
})

describe('normalize helpers', () => {
  it('handles null raw data gracefully', () => {
    const emptyRaw: RawFundData = {
      url: 'https://example.com/',
      source_name: 'value_research',
      scraped_at: new Date().toISOString(),
      content_hash: 'abc',
      http_status: 200,
      extracted: {
        fund_name: null,
        amc_name: null,
        category: null,
        fund_type: null,
        risk_level: null,
        expense_ratio_text: null,
        exit_load_text: null,
        aum_text: null,
        nav_text: null,
        fund_manager: null,
        launch_date_text: null,
        minimum_sip_text: null,
        minimum_investment_text: null,
        fund_objective: null,
        investment_strategy: null,
        top_holdings_raw: [],
        sector_allocation_raw: [],
        asset_allocation_raw: { equity_text: null, debt_text: null, cash_text: null, other_text: null },
        return_1y_text: null,
        return_3y_text: null,
        return_5y_text: null,
        benchmark: null,
        tax_information: null,
        fund_description: null,
        faq_raw: [],
      },
    }
    const canonical = mapValueResearchToCanonical(emptyRaw)
    expect(canonical.fund_name).toBe('Unknown Fund')
    expect(canonical.top_holdings).toEqual([])
    expect(canonical.return_1y).toBeNull()
    expect(canonical.nav).toBeNull()
  })
})
