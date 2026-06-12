import { describe, it, expect } from 'vitest'
import { validateCanonical } from '@/lib/validators/canonical-validator'
import type { CanonicalFundRecord } from '@/lib/types/canonical'

function makeValidRecord(overrides: Partial<CanonicalFundRecord> = {}): CanonicalFundRecord {
  return {
    fund_name: 'Test Large Cap Fund',
    amc_name: 'Test AMC',
    category: 'Equity > Large Cap',
    fund_type: 'Open-ended',
    risk_level: 'High',
    expense_ratio: 1.2,
    exit_load: '1% within 1 year',
    aum: 5000,
    nav: 120.5,
    fund_manager: 'John Doe',
    launch_date: '2015-01-01',
    minimum_sip: 500,
    minimum_investment: 5000,
    fund_objective: 'Long term capital appreciation through equity investments.',
    investment_strategy: 'Bottom-up stock selection with quality focus.',
    top_holdings: [
      { name: 'HDFC Bank', percentage: 9.5, sector: 'Financial Services' },
    ],
    sector_allocation: [
      { sector: 'Financial Services', percentage: 32.5 },
    ],
    asset_allocation: { equity: 95, debt: 0, cash: 5, other: 0 },
    return_1y: 18.5,
    return_3y: 14.2,
    return_5y: 16.8,
    benchmark: 'BSE 100 TRI',
    tax_information: 'LTCG 10% above ₹1L',
    fund_description: 'A large cap equity fund.',
    faq_content: [
      { question: 'Is this risky?', answer: 'Moderately.' },
    ],
    source_name: 'value_research',
    source_url: 'https://www.valueresearchonline.com/funds/15831/test-fund/',
    last_scraped_date: new Date().toISOString(),
    schema_version: '1.0',
    ...overrides,
  }
}

describe('canonical validator', () => {
  it('passes a fully valid record', () => {
    const result = validateCanonical(makeValidRecord())
    expect(result.valid).toBe(true)
    expect(result.errors).toEqual([])
  })

  it('accepts null for optional fields', () => {
    const result = validateCanonical(makeValidRecord({
      category: null,
      fund_type: null,
      risk_level: null,
      expense_ratio: null,
      nav: null,
      aum: null,
      return_1y: null,
      return_3y: null,
      return_5y: null,
    }))
    expect(result.valid).toBe(true)
  })

  it('accepts empty arrays for holdings / sectors / faq', () => {
    const result = validateCanonical(makeValidRecord({
      top_holdings: [],
      sector_allocation: [],
      faq_content: [],
    }))
    expect(result.valid).toBe(true)
  })

  it('rejects missing fund_name', () => {
    const result = validateCanonical({ ...makeValidRecord(), fund_name: '' })
    expect(result.valid).toBe(false)
    expect(result.errors.some(e => e.includes('fund_name'))).toBe(true)
  })

  it('rejects invalid source_name', () => {
    const result = validateCanonical(makeValidRecord({ source_name: 'unknown_source' as never }))
    expect(result.valid).toBe(false)
  })

  it('rejects invalid source_url', () => {
    const result = validateCanonical(makeValidRecord({ source_url: 'not-a-url' }))
    expect(result.valid).toBe(false)
    expect(result.errors.some(e => e.includes('source_url'))).toBe(true)
  })

  it('rejects invalid launch_date format', () => {
    const result = validateCanonical(makeValidRecord({ launch_date: '01/01/2015' }))
    expect(result.valid).toBe(false)
  })

  it('rejects expense_ratio above 10', () => {
    const result = validateCanonical(makeValidRecord({ expense_ratio: 15 }))
    expect(result.valid).toBe(false)
  })

  it('warns when nav is null', () => {
    const result = validateCanonical(makeValidRecord({ nav: null }))
    expect(result.valid).toBe(true)
    expect(result.warnings.some(w => w.includes('nav'))).toBe(true)
  })

  it('warns when all returns are null', () => {
    const result = validateCanonical(makeValidRecord({
      return_1y: null,
      return_3y: null,
      return_5y: null,
    }))
    expect(result.valid).toBe(true)
    expect(result.warnings.some(w => w.includes('return'))).toBe(true)
  })

  it('rejects non-object input', () => {
    expect(validateCanonical(null).valid).toBe(false)
    expect(validateCanonical('string').valid).toBe(false)
    expect(validateCanonical(42).valid).toBe(false)
  })

  it('does NOT warn when expense_ratio is 0 (zero is valid, not missing)', () => {
    const result = validateCanonical(makeValidRecord({ expense_ratio: 0 }))
    expect(result.valid).toBe(true)
    expect(result.warnings.some(w => w.includes('expense_ratio'))).toBe(false)
  })

  it('does NOT warn when nav is 0 (zero is valid, not missing)', () => {
    const result = validateCanonical(makeValidRecord({ nav: 0 }))
    expect(result.valid).toBe(true)
    expect(result.warnings.some(w => w.includes('nav'))).toBe(false)
  })

  it('does NOT warn when aum is 0 (zero is valid, not missing)', () => {
    const result = validateCanonical(makeValidRecord({ aum: 0 }))
    expect(result.valid).toBe(true)
    expect(result.warnings.some(w => w.includes('aum'))).toBe(false)
  })

  it('rejects empty schema_version string', () => {
    const result = validateCanonical(makeValidRecord({ schema_version: '' }))
    expect(result.valid).toBe(false)
    expect(result.errors.some(e => e.includes('schema_version'))).toBe(true)
  })
})
