import { describe, it, expect } from 'vitest'
import { sha256, contentHash, shortHash, docId } from '@/lib/hash'

describe('hash utilities', () => {
  it('sha256 produces 64-char hex string', () => {
    const h = sha256('hello world')
    expect(h).toHaveLength(64)
    expect(h).toMatch(/^[a-f0-9]+$/)
  })

  it('sha256 is deterministic', () => {
    expect(sha256('test')).toBe(sha256('test'))
  })

  it('sha256 different inputs produce different hashes', () => {
    expect(sha256('abc')).not.toBe(sha256('def'))
  })

  it('contentHash stringifies objects', () => {
    const h1 = contentHash({ a: 1, b: 2 })
    const h2 = contentHash({ a: 1, b: 2 })
    expect(h1).toBe(h2)
    expect(h1).toHaveLength(64)
  })

  it('contentHash detects object mutations', () => {
    const h1 = contentHash({ nav: 100 })
    const h2 = contentHash({ nav: 101 })
    expect(h1).not.toBe(h2)
  })

  it('shortHash returns first 12 chars', () => {
    const h = shortHash('some content')
    expect(h).toHaveLength(12)
    expect(h).toBe(sha256('some content').slice(0, 12))
  })

  it('docId is deterministic for same inputs', () => {
    const id1 = docId('HDFC Large Cap', 'value_research', 'fund_overview', 'some markdown')
    const id2 = docId('HDFC Large Cap', 'value_research', 'fund_overview', 'some markdown')
    expect(id1).toBe(id2)
  })

  it('docId changes when content changes', () => {
    const id1 = docId('HDFC Large Cap', 'value_research', 'fund_overview', 'version 1')
    const id2 = docId('HDFC Large Cap', 'value_research', 'fund_overview', 'version 2')
    expect(id1).not.toBe(id2)
  })

  it('docId changes when section type changes', () => {
    const id1 = docId('Fund A', 'value_research', 'fund_overview', 'content')
    const id2 = docId('Fund A', 'value_research', 'returns', 'content')
    expect(id1).not.toBe(id2)
  })

  it('docId changes when source changes', () => {
    const id1 = docId('Fund A', 'value_research', 'fund_overview', 'content')
    const id2 = docId('Fund A', 'morningstar', 'fund_overview', 'content')
    expect(id1).not.toBe(id2)
  })
})

describe('content-based deduplication', () => {
  it('same HTML produces same content hash', () => {
    const html = '<html><body>Unchanged content</body></html>'
    expect(sha256(html)).toBe(sha256(html))
  })

  it('minor HTML change produces different content hash', () => {
    const html1 = '<html><body>NAV: 100</body></html>'
    const html2 = '<html><body>NAV: 101</body></html>'
    expect(sha256(html1)).not.toBe(sha256(html2))
  })

  it('content hash can detect unchanged funds', () => {
    const fundData = { fund_name: 'Test Fund', nav: 100, aum: 5000 }
    const hash1 = contentHash(fundData)
    const hash2 = contentHash({ ...fundData })
    expect(hash1).toBe(hash2)
  })
})
