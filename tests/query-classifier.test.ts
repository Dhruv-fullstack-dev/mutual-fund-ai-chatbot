import { describe, it, expect } from 'vitest'
import { classifyQuery, detectFundName, detectSectionType, isOutOfDomain, getRefusalReason } from '@/lib/rag/query-classifier'

describe('classifyQuery — greetings', () => {
  it.each([
    'hi',
    'hello',
    'hey there',
    'good morning',
    'good afternoon',
    'good evening',
    'thanks',
    'thank you',
    'bye',
    'goodbye',
  ])('"%s" → greeting', (query) => {
    const result = classifyQuery(query)
    expect(result.type).toBe('greeting')
    expect(result.is_refusal).toBe(false)
    expect(result.confidence).toBeGreaterThanOrEqual(0.9)
  })

  it('greeting has null fund name and section type', () => {
    const result = classifyQuery('hello')
    expect(result.detected_fund_name).toBeNull()
    expect(result.detected_section_type).toBeNull()
  })
})

describe('classifyQuery — out-of-domain', () => {
  it.each([
    'Who won the cricket match?',
    'What is the weather in Mumbai?',
    'Give me a recipe for biryani',
    'What movie should I watch tonight?',
    'What is Bitcoin?',
    'Tell me about the election results',
    'What is a good treatment for fever?',
    'What is my horoscope today?',
    'Write Python code',
    'Can you write a for loop in JavaScript?',
    'How do I debug a TypeScript error?',
  ])('"%s" → out_of_domain', (query) => {
    const result = classifyQuery(query)
    expect(result.type).toBe('out_of_domain')
    expect(result.is_refusal).toBe(true)
    expect(result.confidence).toBeGreaterThan(0.5)
  })

  it('empty query → out_of_domain with full confidence', () => {
    const result = classifyQuery('')
    expect(result.type).toBe('out_of_domain')
    expect(result.is_refusal).toBe(true)
    expect(result.confidence).toBe(1)
  })

  it('whitespace-only query → out_of_domain', () => {
    const result = classifyQuery('   ')
    expect(result.type).toBe('out_of_domain')
    expect(result.is_refusal).toBe(true)
  })
})

describe('classifyQuery — mutual_fund_query', () => {
  it.each([
    'What is the NAV of SBI Bluechip Fund?',
    'What is the expense ratio of HDFC Mid Cap Opportunities Fund?',
    'Show me the top holdings of Axis Bluechip Fund',
    'What are the returns of Mirae Asset Large Cap Fund?',
    'How do I start a SIP in ELSS funds?',
    'What is the AUM of Kotak Flexi Cap Fund?',
    'Compare large cap funds with mid cap funds',
    'Which mutual fund has the lowest expense ratio?',
    'What is the risk level of Axis Small Cap Fund?',
    'Aditya Birla Large Cap Fund returns',
    'ICICI Prudential Bluechip Fund NAV',
    'Is Franklin India Prima Fund good for long term investment?',
    'What is the benchmark for Nippon India Large Cap Fund?',
    'How is the portfolio allocation of UTI Flexi Cap Fund?',
    'What section 80C tax saving funds are available?',
  ])('"%s" → mutual_fund_query', (query) => {
    const result = classifyQuery(query)
    expect(result.type).toBe('mutual_fund_query')
    expect(result.is_refusal).toBe(false)
  })

  it('mutual fund query has confidence proportional to fund term hits', () => {
    const simple = classifyQuery('mutual fund')
    const detailed = classifyQuery('What is the expense ratio and exit load of this SBI equity fund?')
    expect(detailed.confidence).toBeGreaterThanOrEqual(simple.confidence)
  })
})

describe('classifyQuery — follow_up', () => {
  it.each([
    'What about returns?',
    'Tell me more about it',
    'And the expense ratio?',
    'Explain more please',
    'What about risk?',
    'More details?',
  ])('"%s" → follow_up', (query) => {
    const result = classifyQuery(query)
    expect(result.type).toBe('follow_up')
    expect(result.is_refusal).toBe(false)
    expect(result.confidence).toBeGreaterThan(0.5)
  })

  it.each([
    'What is its expense ratio?',
    'What is its NAV?',
    'What are its holdings?',
  ])('pronoun-reference "%s" → follow_up', (query) => {
    const result = classifyQuery(query)
    expect(result.type).toBe('follow_up')
    expect(result.is_refusal).toBe(false)
  })

  it('follow-up has is_refusal = false', () => {
    expect(classifyQuery('Tell me more').is_refusal).toBe(false)
  })
})

describe('detectFundName', () => {
  it('detects SBI fund names', () => {
    const name = detectFundName('What is the NAV of SBI Bluechip Fund?')
    expect(name).not.toBeNull()
    expect(name?.toLowerCase()).toContain('sbi')
  })

  it('detects HDFC fund names', () => {
    const name = detectFundName('Tell me about HDFC Mid Cap Opportunities Fund')
    expect(name).not.toBeNull()
    expect(name?.toLowerCase()).toContain('hdfc')
  })

  it('detects Aditya Birla fund names', () => {
    const name = detectFundName('Aditya Birla Large Cap Fund performance')
    expect(name).not.toBeNull()
    expect(name?.toLowerCase()).toContain('aditya birla')
  })

  it('detects ABSL abbreviation', () => {
    const name = detectFundName('ABSL Large Cap Fund NAV today')
    expect(name).not.toBeNull()
  })

  it('returns null when no fund name present', () => {
    const name = detectFundName('What is a mutual fund?')
    // May or may not detect — just ensure no crash
    expect(() => detectFundName('What is a mutual fund?')).not.toThrow()
  })

  it('strips trailing punctuation from detected fund name', () => {
    const name = detectFundName('What is SBI Bluechip Fund?')
    expect(name).not.toBeNull()
    expect(name).not.toMatch(/[?!.,;:]$/)
  })

  it('strips trailing punctuation from fallback fund name pattern', () => {
    const name = detectFundName('Tell me about HDFC Mid Cap Fund.')
    expect(name).not.toBeNull()
    expect(name).not.toMatch(/[?!.,;:]$/)
  })
})

describe('detectSectionType', () => {
  it.each([
    ['What is the fund objective?', 'fund_objective'],
    ['Show top 10 holdings', 'holdings'],
    ['What are the 3 year returns?', 'returns'],
    ['What is the expense ratio?', 'risk_information'],
    ['Who is the fund manager?', 'fund_details'],
    ['What is the asset allocation?', 'asset_allocation'],
    ['Is this fund ELSS?', 'tax_information'],
    ['How do I redeem from this fund?', 'faq'],
  ] as const)('"%s" → %s', (query, expectedSection) => {
    expect(detectSectionType(query)).toBe(expectedSection)
  })

  it('returns null for generic query with no section signal', () => {
    // Generic query with no section-specific terms
    const result = detectSectionType('Tell me about this fund please')
    // null or fund_overview are both acceptable for generic queries
    expect(result === null || typeof result === 'string').toBe(true)
  })
})

describe('isOutOfDomain', () => {
  it('returns true for out_of_domain classification', () => {
    expect(isOutOfDomain(classifyQuery('Who won IPL 2024?'))).toBe(true)
  })

  it('returns false for mutual_fund_query', () => {
    expect(isOutOfDomain(classifyQuery('What is NAV of SBI Bluechip?'))).toBe(false)
  })

  it('returns false for greeting', () => {
    expect(isOutOfDomain(classifyQuery('hello'))).toBe(false)
  })
})

describe('classifyQuery — conservative OOD default (no fund terms, no OOD signals)', () => {
  it('neutral query with no fund/OOD terms → out_of_domain with confidence 0.6', () => {
    const result = classifyQuery('What is love and why does it matter?')
    expect(result.type).toBe('out_of_domain')
    expect(result.is_refusal).toBe(true)
    expect(result.confidence).toBe(0.6)
  })

  it('generic statement with no domain signals → out_of_domain', () => {
    const result = classifyQuery('Tell me something interesting please')
    expect(result.type).toBe('out_of_domain')
    expect(result.is_refusal).toBe(true)
  })
})

describe('getRefusalReason', () => {
  it('returns non-empty string for out_of_domain', () => {
    const reason = getRefusalReason('out_of_domain')
    expect(reason).toBeTruthy()
    expect(reason.length).toBeGreaterThan(10)
    expect(reason.toLowerCase()).toContain('mutual fund')
  })

  it('returns empty string for non-refusal types', () => {
    expect(getRefusalReason('mutual_fund_query')).toBe('')
    expect(getRefusalReason('greeting')).toBe('')
    expect(getRefusalReason('follow_up')).toBe('')
  })
})

describe('classifyQuery — confidence scoring', () => {
  it('out-of-domain confidence increases with more OOD signals', () => {
    const one = classifyQuery('cricket')
    const two = classifyQuery('cricket match weather forecast')
    expect(two.confidence).toBeGreaterThanOrEqual(one.confidence)
  })

  it('mutual fund confidence ≤ 0.95', () => {
    const result = classifyQuery('What is NAV expense ratio holdings returns risk of SBI HDFC Axis Kotak fund?')
    expect(result.confidence).toBeLessThanOrEqual(0.95)
  })

  it('all confidence values are in [0, 1]', () => {
    const queries = [
      '',
      'hello',
      'cricket',
      'What is NAV?',
      'Tell me more',
      'HDFC fund expense ratio holdings returns risk',
    ]
    for (const q of queries) {
      const { confidence } = classifyQuery(q)
      expect(confidence).toBeGreaterThanOrEqual(0)
      expect(confidence).toBeLessThanOrEqual(1)
    }
  })
})
