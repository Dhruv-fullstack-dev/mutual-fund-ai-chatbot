import { describe, it, expect } from 'vitest'
import { FundNameResolver, FUND_REGISTRY } from '@/lib/rag/fund-name-resolver'

const resolver = new FundNameResolver()

describe('FundNameResolver — Aditya Birla Sun Life variants (spec requirement)', () => {
  it('"Aditya Birla Large Cap" (short form) resolves to canonical name', () => {
    const result = resolver.resolve('Aditya Birla Large Cap')
    expect(result).not.toBeNull()
    expect(result!.canonical_name).toBe('Aditya Birla Sun Life Large Cap Fund')
    expect(result!.match_confidence).toBeGreaterThanOrEqual(0.5)
  })

  it('"Aditya Birla Large Cap Fund" (full name) resolves to canonical name', () => {
    const result = resolver.resolve('Aditya Birla Large Cap Fund')
    expect(result).not.toBeNull()
    expect(result!.canonical_name).toBe('Aditya Birla Sun Life Large Cap Fund')
  })

  it('"Aditya Birla Large Cap Direct Plan" (plan variant) resolves to canonical name', () => {
    const result = resolver.resolve('Aditya Birla Large Cap Direct Plan')
    expect(result).not.toBeNull()
    expect(result!.canonical_name).toBe('Aditya Birla Sun Life Large Cap Fund')
  })

  it('"ABSL Large Cap Fund" (abbreviation) resolves correctly', () => {
    const result = resolver.resolve('ABSL Large Cap Fund')
    expect(result).not.toBeNull()
    expect(result!.canonical_name).toBe('Aditya Birla Sun Life Large Cap Fund')
  })

  it('resolved fund has amc_name', () => {
    const result = resolver.resolve('Aditya Birla Large Cap Fund')
    expect(result!.amc_name).toBe('Aditya Birla Sun Life AMC')
  })

  it('resolved fund has aliases array', () => {
    const result = resolver.resolve('Aditya Birla Large Cap Fund')
    expect(Array.isArray(result!.aliases)).toBe(true)
    expect(result!.aliases.length).toBeGreaterThan(0)
  })
})

describe('FundNameResolver — SBI funds', () => {
  it('"SBI Bluechip Fund" resolves', () => {
    const result = resolver.resolve('SBI Bluechip Fund')
    expect(result).not.toBeNull()
    expect(result!.canonical_name).toBe('SBI Bluechip Fund')
    expect(result!.match_confidence).toBeGreaterThanOrEqual(0.9)
  })

  it('"SBI Blue Chip Fund" (space variant) resolves', () => {
    const result = resolver.resolve('SBI Blue Chip Fund')
    expect(result).not.toBeNull()
    expect(result!.canonical_name).toBe('SBI Bluechip Fund')
  })

  it('"SBI Bluechip" (no Fund suffix) resolves', () => {
    const result = resolver.resolve('SBI Bluechip')
    expect(result).not.toBeNull()
    expect(result!.canonical_name).toBe('SBI Bluechip Fund')
  })

  it('"SBI Small Cap Fund" resolves', () => {
    const result = resolver.resolve('SBI Small Cap Fund')
    expect(result).not.toBeNull()
    expect(result!.canonical_name).toBe('SBI Small Cap Fund')
  })

  it('"SBI ELSS" resolves to SBI Long Term Equity Fund', () => {
    const result = resolver.resolve('SBI ELSS')
    expect(result).not.toBeNull()
    expect(result!.canonical_name).toBe('SBI Long Term Equity Fund')
  })
})

describe('FundNameResolver — HDFC funds', () => {
  it('"HDFC Top 100 Fund" resolves', () => {
    const result = resolver.resolve('HDFC Top 100 Fund')
    expect(result).not.toBeNull()
    expect(result!.canonical_name).toBe('HDFC Top 100 Fund')
  })

  it('"HDFC Mid Cap Fund" resolves to Mid Cap Opportunities', () => {
    const result = resolver.resolve('HDFC Mid Cap Fund')
    expect(result).not.toBeNull()
    expect(result!.canonical_name).toBe('HDFC Mid Cap Opportunities Fund')
  })

  it('"HDFC ELSS" resolves to HDFC ELSS Tax Saver Fund', () => {
    const result = resolver.resolve('HDFC ELSS')
    expect(result).not.toBeNull()
    expect(result!.canonical_name).toBe('HDFC ELSS Tax Saver Fund')
  })
})

describe('FundNameResolver — plan suffix stripping', () => {
  it.each([
    'SBI Bluechip Fund - Direct Plan',
    'SBI Bluechip Fund - Regular Plan',
    'SBI Bluechip Fund Growth',
    'SBI Bluechip Fund IDCW',
    'SBI Bluechip Fund Direct',
  ])('"%s" strips plan suffix and resolves', (input) => {
    const result = resolver.resolve(input)
    expect(result).not.toBeNull()
    expect(result!.canonical_name).toBe('SBI Bluechip Fund')
  })
})

describe('FundNameResolver — other AMCs', () => {
  it('"Axis Bluechip Fund" resolves', () => {
    const result = resolver.resolve('Axis Bluechip Fund')
    expect(result).not.toBeNull()
    expect(result!.canonical_name).toBe('Axis Bluechip Fund')
  })

  it('"Mirae Asset Large Cap Fund" resolves', () => {
    const result = resolver.resolve('Mirae Asset Large Cap Fund')
    expect(result).not.toBeNull()
    expect(result!.canonical_name).toBe('Mirae Asset Large Cap Fund')
  })

  it('"Parag Parikh Flexi Cap Fund" resolves', () => {
    const result = resolver.resolve('Parag Parikh Flexi Cap Fund')
    expect(result).not.toBeNull()
    expect(result!.canonical_name).toBe('Parag Parikh Flexi Cap Fund')
  })

  it('"PPFAS flexi cap" (abbreviation) resolves to Parag Parikh', () => {
    const result = resolver.resolve('PPFAS flexi cap')
    expect(result).not.toBeNull()
    expect(result!.canonical_name).toBe('Parag Parikh Flexi Cap Fund')
  })

  it('"Nippon India Small Cap Fund" resolves', () => {
    const result = resolver.resolve('Nippon India Small Cap Fund')
    expect(result).not.toBeNull()
    expect(result!.canonical_name).toBe('Nippon India Small Cap Fund')
  })

  it('"UTI Nifty 50 Index Fund" resolves', () => {
    const result = resolver.resolve('UTI Nifty 50 Index Fund')
    expect(result).not.toBeNull()
    expect(result!.canonical_name).toBe('UTI Nifty 50 Index Fund')
  })
})

describe('FundNameResolver — no match', () => {
  it('returns null for completely unknown fund', () => {
    const result = resolver.resolve('XYZ Totally Unknown Fund ABCDEF')
    expect(result).toBeNull()
  })

  it('returns null for empty string', () => {
    expect(resolver.resolve('')).toBeNull()
  })

  it('returns null for whitespace-only', () => {
    expect(resolver.resolve('   ')).toBeNull()
  })
})

describe('FundNameResolver — confidence scores', () => {
  it('exact alias match has confidence = 1.0', () => {
    const result = resolver.resolve('sbi bluechip fund')
    expect(result).not.toBeNull()
    expect(result!.match_confidence).toBe(1.0)
  })

  it('partial match has lower confidence than exact', () => {
    const exact = resolver.resolve('SBI Bluechip Fund')!
    const partial = resolver.resolve('SBI Bluechip')!
    expect(exact.match_confidence).toBeGreaterThanOrEqual(partial.match_confidence)
  })

  it('all confidence values are in (0, 1]', () => {
    const inputs = ['SBI Bluechip Fund', 'HDFC Top 100', 'Axis Small Cap', 'ABSL Large Cap']
    for (const input of inputs) {
      const result = resolver.resolve(input)
      if (result) {
        expect(result.match_confidence).toBeGreaterThan(0)
        expect(result.match_confidence).toBeLessThanOrEqual(1)
      }
    }
  })
})

describe('FundNameResolver — custom registry', () => {
  it('uses provided registry instead of default', () => {
    const customResolver = new FundNameResolver([
      {
        canonical_name: 'Test Fund',
        amc_name: 'Test AMC',
        aliases: ['test fund', 'tf fund'],
      },
    ])
    const result = customResolver.resolve('tf fund')
    expect(result).not.toBeNull()
    expect(result!.canonical_name).toBe('Test Fund')
  })

  it('listFunds() returns all canonical names', () => {
    const funds = resolver.listFunds()
    expect(Array.isArray(funds)).toBe(true)
    expect(funds.length).toBe(FUND_REGISTRY.length)
    expect(funds).toContain('SBI Bluechip Fund')
    expect(funds).toContain('Aditya Birla Sun Life Large Cap Fund')
  })
})
