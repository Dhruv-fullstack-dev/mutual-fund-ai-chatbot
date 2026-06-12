import { describe, it, expect } from 'vitest'
import { readFileSync } from 'fs'
import path from 'path'
import { extractValueResearch } from '@/lib/scrapers/value-research/extractor'
import { extractMorningstar } from '@/lib/scrapers/morningstar/extractor'

const FIXTURES = path.join(__dirname, 'fixtures')

function loadFixture(name: string): string {
  return readFileSync(path.join(FIXTURES, name), 'utf8')
}

describe('Value Research extractor', () => {
  const html = loadFixture('value-research-fund.html')
  const result = extractValueResearch(html)

  it('extracts fund name', () => {
    expect(result.fund_name).toContain('Aditya Birla Sun Life Large Cap Fund')
  })

  it('extracts amc name from fund name prefix', () => {
    expect(result.amc_name).toBe('Aditya Birla Sun Life')
  })

  it('extracts category from breadcrumb', () => {
    expect(result.category).toContain('Large Cap')
  })

  it('extracts fund manager', () => {
    expect(result.fund_manager).toContain('Mahesh Patil')
  })

  it('extracts nav text', () => {
    expect(result.nav_text).not.toBeNull()
    expect(result.nav_text).toContain('412')
  })

  it('extracts top holdings', () => {
    expect(result.top_holdings_raw.length).toBeGreaterThan(0)
    expect(result.top_holdings_raw[0].name).toBe('HDFC Bank Ltd')
  })

  it('extracts sector allocation', () => {
    expect(result.sector_allocation_raw.length).toBeGreaterThan(0)
    expect(result.sector_allocation_raw[0].sector).toBe('Financial Services')
  })

  it('extracts 1Y return', () => {
    expect(result.return_1y_text).not.toBeNull()
    expect(result.return_1y_text).toContain('18.50')
  })

  it('extracts 3Y return', () => {
    expect(result.return_3y_text).not.toBeNull()
  })

  it('extracts 5Y return', () => {
    expect(result.return_5y_text).not.toBeNull()
  })

  it('extracts risk level', () => {
    expect(result.risk_level).not.toBeNull()
    expect(result.risk_level?.toLowerCase()).toContain('high')
  })

  it('extracts asset allocation equity', () => {
    expect(result.asset_allocation_raw.equity_text).not.toBeNull()
  })

  it('extracts tax information', () => {
    expect(result.tax_information).not.toBeNull()
    // Extractor captures text after the tax label, not the label itself
    expect(result.tax_information).toMatch(/10%|15%|gain/i)
  })

  it('extracts faq', () => {
    expect(result.faq_raw.length).toBeGreaterThan(0)
    expect(result.faq_raw[0].question).toBeTruthy()
    expect(result.faq_raw[0].answer).toBeTruthy()
  })

  it('returns null for missing fields gracefully', () => {
    const emptyResult = extractValueResearch('<html><body></body></html>')
    expect(emptyResult.fund_name).toBeNull()
    expect(emptyResult.top_holdings_raw).toEqual([])
    expect(emptyResult.sector_allocation_raw).toEqual([])
    expect(emptyResult.faq_raw).toEqual([])
  })
})

describe('Morningstar extractor', () => {
  const html = loadFixture('morningstar-fund.html')
  const result = extractMorningstar(html)

  it('extracts fund name', () => {
    expect(result.fund_name).toContain('Parag Parikh Flexi Cap Fund')
  })

  it('extracts amc name', () => {
    expect(result.amc_name).toContain('PPFAS')
  })

  it('extracts category', () => {
    expect(result.category).toContain('Flexi Cap')
  })

  it('extracts nav text', () => {
    expect(result.nav_text).not.toBeNull()
    expect(result.nav_text).toContain('78')
  })

  it('extracts top holdings with sector', () => {
    expect(result.top_holdings_raw.length).toBeGreaterThan(0)
    expect(result.top_holdings_raw[0].sector).toBeTruthy()
  })

  it('extracts 1Y return via id selectors', () => {
    expect(result.return_1y_text).not.toBeNull()
    expect(result.return_1y_text).toContain('22.40')
  })

  it('extracts asset allocation from table', () => {
    expect(result.asset_allocation_raw.equity_text).not.toBeNull()
    expect(result.asset_allocation_raw.cash_text).not.toBeNull()
  })

  it('extracts faq from details/summary', () => {
    expect(result.faq_raw.length).toBeGreaterThan(0)
  })

  it('returns null for missing fields gracefully', () => {
    const emptyResult = extractMorningstar('<html><body></body></html>')
    expect(emptyResult.fund_name).toBeNull()
    expect(emptyResult.top_holdings_raw).toEqual([])
  })
})
