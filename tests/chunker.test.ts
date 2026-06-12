import { describe, it, expect } from 'vitest'
import { chunkSectionDocument, chunkSectionDocuments, validateChunk } from '@/lib/embeddings/chunker'
import type { SectionDocument } from '@/lib/types/canonical'

function makeSection(overrides: Partial<SectionDocument> = {}): SectionDocument {
  return {
    doc_id: 'abc123'.padEnd(64, '0'),
    fund_name: 'SBI Bluechip Fund',
    amc_name: 'SBI Mutual Fund',
    source_name: 'value_research',
    source_url: 'https://www.valueresearchonline.com/funds/100/sbi-bluechip/',
    source_priority: 1,
    section_type: 'fund_overview',
    section_heading: 'Fund Overview',
    scrape_date: '2024-01-15T10:00:00.000Z',
    version: 1,
    status: 'active',
    content_markdown: '## SBI Bluechip Fund\n\nNAV: ₹72.5 | AUM: ₹45,000 Cr\n\nA large cap equity fund.',
    structured_data: { nav: 72.5, aum: 45000, category: 'Equity > Large Cap' },
    ...overrides,
  }
}

describe('chunkSectionDocument', () => {
  it('maps doc_id to chunk_id', () => {
    const section = makeSection()
    const chunk = chunkSectionDocument(section)
    expect(chunk.chunk_id).toBe(section.doc_id)
  })

  it('maps content_markdown to content', () => {
    const section = makeSection()
    const chunk = chunkSectionDocument(section)
    expect(chunk.content).toBe(section.content_markdown)
  })

  it('preserves all metadata fields', () => {
    const section = makeSection()
    const chunk = chunkSectionDocument(section)
    expect(chunk.fund_name).toBe('SBI Bluechip Fund')
    expect(chunk.amc_name).toBe('SBI Mutual Fund')
    expect(chunk.source_name).toBe('value_research')
    expect(chunk.source_url).toBe(section.source_url)
    expect(chunk.source_priority).toBe(1)
    expect(chunk.section_type).toBe('fund_overview')
    expect(chunk.section_heading).toBe('Fund Overview')
    expect(chunk.scrape_date).toBe(section.scrape_date)
  })

  it('extracts category from structured_data', () => {
    const section = makeSection({ structured_data: { category: 'Equity > Large Cap' } })
    const chunk = chunkSectionDocument(section)
    expect(chunk.category).toBe('Equity > Large Cap')
  })

  it('sets category to null when not in structured_data', () => {
    const section = makeSection({ structured_data: {} })
    const chunk = chunkSectionDocument(section)
    expect(chunk.category).toBeNull()
  })

  it('computes char_count from content length', () => {
    const section = makeSection()
    const chunk = chunkSectionDocument(section)
    expect(chunk.char_count).toBe(section.content_markdown.length)
  })

  it('computes token_estimate as ~charCount/4', () => {
    const content = 'a'.repeat(400)
    const section = makeSection({ content_markdown: content })
    const chunk = chunkSectionDocument(section)
    expect(chunk.token_estimate).toBe(100)
  })

  it('preserves structured_data', () => {
    const section = makeSection()
    const chunk = chunkSectionDocument(section)
    expect(chunk.structured_data).toEqual(section.structured_data)
  })
})

describe('chunkSectionDocuments', () => {
  it('returns one chunk per section', () => {
    const sections = [
      makeSection({ section_type: 'fund_overview' }),
      makeSection({ section_type: 'returns', doc_id: 'def456'.padEnd(64, '0') }),
      makeSection({ section_type: 'holdings', doc_id: 'ghi789'.padEnd(64, '0') }),
    ]
    const chunks = chunkSectionDocuments(sections)
    expect(chunks.length).toBe(3)
  })

  it('returns empty array for empty input', () => {
    expect(chunkSectionDocuments([])).toEqual([])
  })

  it('preserves order', () => {
    const sections = [
      makeSection({ section_type: 'fund_overview' }),
      makeSection({ section_type: 'returns', doc_id: 'ret'.padEnd(64, '0') }),
    ]
    const chunks = chunkSectionDocuments(sections)
    expect(chunks[0].section_type).toBe('fund_overview')
    expect(chunks[1].section_type).toBe('returns')
  })
})

describe('validateChunk', () => {
  it('returns no errors for valid chunk', () => {
    const chunk = chunkSectionDocument(makeSection())
    expect(validateChunk(chunk)).toEqual([])
  })

  it('errors on empty chunk_id', () => {
    const chunk = chunkSectionDocument(makeSection({ doc_id: '' }))
    expect(validateChunk(chunk).some(e => e.includes('chunk_id'))).toBe(true)
  })

  it('errors on empty content', () => {
    const chunk = chunkSectionDocument(makeSection({ content_markdown: '' }))
    expect(validateChunk(chunk).some(e => e.includes('content'))).toBe(true)
  })

  it('errors on empty fund_name', () => {
    const chunk = chunkSectionDocument(makeSection({ fund_name: '' }))
    expect(validateChunk(chunk).some(e => e.includes('fund_name'))).toBe(true)
  })

  it('warns when token_estimate exceeds 2048', () => {
    const bigContent = 'word '.repeat(3000)
    const chunk = chunkSectionDocument(makeSection({ content_markdown: bigContent }))
    expect(validateChunk(chunk).some(e => e.includes('2048'))).toBe(true)
  })

  it('does not warn for content exactly at limit', () => {
    const content = 'a'.repeat(8192) // exactly 2048 tokens
    const chunk = chunkSectionDocument(makeSection({ content_markdown: content }))
    expect(validateChunk(chunk)).toEqual([])
  })
})

describe('section type coverage', () => {
  const sectionTypes = [
    'fund_overview', 'fund_objective', 'fund_details',
    'returns', 'holdings', 'asset_allocation',
    'risk_information', 'tax_information', 'faq',
  ] as const

  it.each(sectionTypes)('chunks %s section correctly', (sectionType) => {
    const section = makeSection({
      section_type: sectionType,
      content_markdown: `## ${sectionType}\n\nContent for ${sectionType} section.`,
    })
    const chunk = chunkSectionDocument(section)
    expect(chunk.section_type).toBe(sectionType)
    expect(chunk.content).toContain(sectionType)
  })
})
