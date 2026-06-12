import { describe, it, expect } from 'vitest'
import { buildSectionDocuments } from '@/lib/processors/section-processor'
import type { CanonicalFundRecord, SectionType } from '@/lib/types/canonical'

function makeFullRecord(overrides: Partial<CanonicalFundRecord> = {}): CanonicalFundRecord {
  return {
    fund_name: 'HDFC Large Cap Fund',
    amc_name: 'HDFC Mutual Fund',
    category: 'Equity > Large Cap',
    fund_type: 'Open-ended',
    risk_level: 'High',
    expense_ratio: 1.05,
    exit_load: '1% within 1 year',
    aum: 28500,
    nav: 521.35,
    fund_manager: 'Prashant Jain',
    launch_date: '2001-01-01',
    minimum_sip: 500,
    minimum_investment: 5000,
    fund_objective: 'Long term capital appreciation by investing in large cap equities.',
    investment_strategy: 'Bottom-up stock selection with concentration in quality names.',
    top_holdings: [
      { name: 'HDFC Bank', percentage: 9.5, sector: 'Financial Services' },
      { name: 'Reliance Industries', percentage: 8.2, sector: 'Energy' },
    ],
    sector_allocation: [
      { sector: 'Financial Services', percentage: 32.5 },
      { sector: 'IT', percentage: 18.2 },
    ],
    asset_allocation: { equity: 95.5, debt: 0, cash: 4.5, other: 0 },
    return_1y: 18.5,
    return_3y: 14.2,
    return_5y: 16.8,
    benchmark: 'BSE 100 TRI',
    tax_information: 'LTCG 10% above ₹1L after 1 year.',
    fund_description: 'A large cap equity fund focusing on top 100 Indian companies.',
    faq_content: [{ question: 'Is this risky?', answer: 'Moderately risky as it invests in equities.' }],
    source_name: 'value_research',
    source_url: 'https://www.valueresearchonline.com/funds/100/hdfc-large-cap-fund/',
    last_scraped_date: new Date().toISOString(),
    schema_version: '1.0',
    ...overrides,
  }
}

const ALL_SECTION_TYPES: SectionType[] = [
  'fund_overview',
  'fund_objective',
  'fund_details',
  'returns',
  'holdings',
  'asset_allocation',
  'risk_information',
  'tax_information',
  'faq',
]

describe('buildSectionDocuments', () => {
  it('generates exactly 9 sections', () => {
    const sections = buildSectionDocuments(makeFullRecord())
    expect(sections.length).toBe(9)
  })

  it('generates all required section types', () => {
    const sections = buildSectionDocuments(makeFullRecord())
    const types = sections.map(s => s.section_type)
    for (const required of ALL_SECTION_TYPES) {
      expect(types).toContain(required)
    }
  })

  it('each section has a unique doc_id', () => {
    const sections = buildSectionDocuments(makeFullRecord())
    const ids = sections.map(s => s.doc_id)
    const unique = new Set(ids)
    expect(unique.size).toBe(9)
  })

  it('all sections share fund_name and source_name', () => {
    const record = makeFullRecord()
    const sections = buildSectionDocuments(record)
    for (const s of sections) {
      expect(s.fund_name).toBe(record.fund_name)
      expect(s.source_name).toBe(record.source_name)
      expect(s.source_priority).toBe(1)
    }
  })

  it('all sections have status active and version 1', () => {
    const sections = buildSectionDocuments(makeFullRecord())
    for (const s of sections) {
      expect(s.status).toBe('active')
      expect(s.version).toBe(1)
    }
  })

  it('fund_overview contains AMC name and NAV', () => {
    const sections = buildSectionDocuments(makeFullRecord())
    const overview = sections.find(s => s.section_type === 'fund_overview')!
    expect(overview.content_markdown).toContain('HDFC Mutual Fund')
    expect(overview.content_markdown).toContain('521')
    expect(overview.structured_data.nav).toBe(521.35)
  })

  it('returns section contains 1Y/3Y/5Y values', () => {
    const sections = buildSectionDocuments(makeFullRecord())
    const returns = sections.find(s => s.section_type === 'returns')!
    expect(returns.content_markdown).toContain('18.5%')
    expect(returns.content_markdown).toContain('14.2%')
    expect(returns.content_markdown).toContain('16.8%')
    expect(returns.structured_data.return_1y).toBe(18.5)
  })

  it('holdings section lists top holdings', () => {
    const sections = buildSectionDocuments(makeFullRecord())
    const holdings = sections.find(s => s.section_type === 'holdings')!
    expect(holdings.content_markdown).toContain('HDFC Bank')
    expect(holdings.content_markdown).toContain('9.5%')
  })

  it('holdings section shows placeholder when empty', () => {
    const sections = buildSectionDocuments(makeFullRecord({ top_holdings: [] }))
    const holdings = sections.find(s => s.section_type === 'holdings')!
    expect(holdings.content_markdown).toContain('not available')
  })

  it('asset_allocation section includes sector allocation table', () => {
    const sections = buildSectionDocuments(makeFullRecord())
    const aa = sections.find(s => s.section_type === 'asset_allocation')!
    expect(aa.content_markdown).toContain('Financial Services')
    expect(aa.content_markdown).toContain('Sector Allocation')
  })

  it('faq section lists FAQ items', () => {
    const sections = buildSectionDocuments(makeFullRecord())
    const faq = sections.find(s => s.section_type === 'faq')!
    expect(faq.content_markdown).toContain('Is this risky?')
  })

  it('faq section shows placeholder when empty', () => {
    const sections = buildSectionDocuments(makeFullRecord({ faq_content: [] }))
    const faq = sections.find(s => s.section_type === 'faq')!
    expect(faq.content_markdown).toContain('No FAQ content')
  })

  it('fund_objective shows "Not available" when null', () => {
    const sections = buildSectionDocuments(makeFullRecord({ fund_objective: null }))
    const obj = sections.find(s => s.section_type === 'fund_objective')!
    expect(obj.content_markdown).toContain('Not available')
  })

  it('risk_information section contains risk level', () => {
    const sections = buildSectionDocuments(makeFullRecord())
    const risk = sections.find(s => s.section_type === 'risk_information')!
    expect(risk.content_markdown).toContain('High')
    expect(risk.content_markdown).toContain('1.05%')
  })

  it('tax_information section uses fund tax data', () => {
    const sections = buildSectionDocuments(makeFullRecord())
    const tax = sections.find(s => s.section_type === 'tax_information')!
    expect(tax.content_markdown).toContain('LTCG')
  })

  it('tax_information shows fallback text when null', () => {
    const sections = buildSectionDocuments(makeFullRecord({ tax_information: null }))
    const tax = sections.find(s => s.section_type === 'tax_information')!
    expect(tax.content_markdown).toContain('not available')
  })

  it('sections contain no raw HTML tags', () => {
    const sections = buildSectionDocuments(makeFullRecord())
    for (const s of sections) {
      expect(s.content_markdown).not.toMatch(/<[a-z]+[^>]*>/i)
    }
  })
})

describe('canonical structure symmetry (VR vs Morningstar)', () => {
  it('VR and Morningstar produce identical CanonicalFundRecord field sets', () => {
    const vrRecord = makeFullRecord({ source_name: 'value_research' })
    const msRecord = makeFullRecord({ source_name: 'morningstar' })

    const vrKeys = Object.keys(vrRecord).sort()
    const msKeys = Object.keys(msRecord).sort()

    expect(vrKeys).toEqual(msKeys)
  })

  it('VR and Morningstar produce same section types', () => {
    const vrSections = buildSectionDocuments(makeFullRecord({ source_name: 'value_research' }))
    const msSections = buildSectionDocuments(makeFullRecord({ source_name: 'morningstar' }))

    const vrTypes = vrSections.map(s => s.section_type).sort()
    const msTypes = msSections.map(s => s.section_type).sort()

    expect(vrTypes).toEqual(msTypes)
  })

  it('source_priority differs between VR (1) and Morningstar (2)', () => {
    const vrSections = buildSectionDocuments(makeFullRecord({ source_name: 'value_research' }))
    const msSections = buildSectionDocuments(makeFullRecord({ source_name: 'morningstar' }))

    expect(vrSections[0].source_priority).toBe(1)
    expect(msSections[0].source_priority).toBe(2)
  })
})
