import type { ResolvedFund } from '../types/rag'

export interface FundEntry {
  canonical_name: string
  amc_name: string
  aliases: string[]
}

// Curated fund alias dictionary — covers major Indian mutual funds and common name variants.
// Phase 4/5 can replace this with a dynamic registry loaded from processed fund data.
export const FUND_REGISTRY: FundEntry[] = [
  // Aditya Birla Sun Life
  {
    canonical_name: 'Aditya Birla Sun Life Large Cap Fund',
    amc_name: 'Aditya Birla Sun Life AMC',
    aliases: [
      'aditya birla large cap',
      'aditya birla large cap fund',
      'aditya birla sun life large cap',
      'aditya birla sun life large cap fund',
      'absl large cap',
      'absl large cap fund',
      'ab large cap fund',
      'birla large cap',
      'birla large cap fund',
      'birla sun life large cap fund',
    ],
  },
  {
    canonical_name: 'Aditya Birla Sun Life Flexi Cap Fund',
    amc_name: 'Aditya Birla Sun Life AMC',
    aliases: [
      'aditya birla flexi cap',
      'aditya birla flexi cap fund',
      'absl flexi cap',
      'absl flexi cap fund',
      'birla flexi cap fund',
    ],
  },
  {
    canonical_name: 'Aditya Birla Sun Life ELSS Tax Saver Fund',
    amc_name: 'Aditya Birla Sun Life AMC',
    aliases: [
      'aditya birla elss',
      'aditya birla tax saver',
      'absl elss',
      'absl tax saver',
      'birla elss fund',
      'birla tax saver fund',
    ],
  },
  // SBI
  {
    canonical_name: 'SBI Bluechip Fund',
    amc_name: 'SBI Funds Management',
    aliases: [
      'sbi bluechip',
      'sbi blue chip',
      'sbi bluechip fund',
      'sbi blue chip fund',
      'sbi large cap',
    ],
  },
  {
    canonical_name: 'SBI Small Cap Fund',
    amc_name: 'SBI Funds Management',
    aliases: [
      'sbi small cap',
      'sbi small cap fund',
      'sbi smallcap fund',
    ],
  },
  {
    canonical_name: 'SBI Magnum Mid Cap Fund',
    amc_name: 'SBI Funds Management',
    aliases: [
      'sbi mid cap',
      'sbi mid cap fund',
      'sbi magnum mid cap',
      'sbi magnum mid cap fund',
    ],
  },
  {
    canonical_name: 'SBI Long Term Equity Fund',
    amc_name: 'SBI Funds Management',
    aliases: [
      'sbi elss',
      'sbi tax saver',
      'sbi long term equity',
      'sbi long term equity fund',
      'sbi magnum tax gain',
    ],
  },
  // HDFC
  {
    canonical_name: 'HDFC Top 100 Fund',
    amc_name: 'HDFC Asset Management Company',
    aliases: [
      'hdfc top 100',
      'hdfc top 100 fund',
      'hdfc large cap',
      'hdfc large cap fund',
      'hdfc top 100 large cap',
    ],
  },
  {
    canonical_name: 'HDFC Mid Cap Opportunities Fund',
    amc_name: 'HDFC Asset Management Company',
    aliases: [
      'hdfc mid cap',
      'hdfc mid cap fund',
      'hdfc mid cap opportunities',
      'hdfc midcap fund',
    ],
  },
  {
    canonical_name: 'HDFC Small Cap Fund',
    amc_name: 'HDFC Asset Management Company',
    aliases: [
      'hdfc small cap',
      'hdfc small cap fund',
      'hdfc smallcap fund',
    ],
  },
  {
    canonical_name: 'HDFC ELSS Tax Saver Fund',
    amc_name: 'HDFC Asset Management Company',
    aliases: [
      'hdfc elss',
      'hdfc tax saver',
      'hdfc elss tax saver',
      'hdfc long term advantage',
    ],
  },
  // ICICI Prudential
  {
    canonical_name: 'ICICI Prudential Bluechip Fund',
    amc_name: 'ICICI Prudential Asset Management Company',
    aliases: [
      'icici bluechip',
      'icici blue chip',
      'icici prudential bluechip',
      'icici prudential blue chip fund',
      'icici large cap fund',
    ],
  },
  {
    canonical_name: 'ICICI Prudential Midcap Fund',
    amc_name: 'ICICI Prudential Asset Management Company',
    aliases: [
      'icici midcap',
      'icici mid cap',
      'icici prudential midcap',
      'icici prudential mid cap fund',
    ],
  },
  {
    canonical_name: 'ICICI Prudential Long Term Equity Fund (Tax Saving)',
    amc_name: 'ICICI Prudential Asset Management Company',
    aliases: [
      'icici elss',
      'icici tax saving',
      'icici prudential elss',
      'icici prudential tax saving',
      'icici long term equity',
    ],
  },
  // Axis
  {
    canonical_name: 'Axis Bluechip Fund',
    amc_name: 'Axis Asset Management Company',
    aliases: [
      'axis bluechip',
      'axis blue chip',
      'axis bluechip fund',
      'axis large cap fund',
    ],
  },
  {
    canonical_name: 'Axis Midcap Fund',
    amc_name: 'Axis Asset Management Company',
    aliases: [
      'axis midcap',
      'axis mid cap',
      'axis midcap fund',
      'axis mid cap fund',
    ],
  },
  {
    canonical_name: 'Axis Small Cap Fund',
    amc_name: 'Axis Asset Management Company',
    aliases: [
      'axis small cap',
      'axis small cap fund',
      'axis smallcap fund',
    ],
  },
  {
    canonical_name: 'Axis Long Term Equity Fund',
    amc_name: 'Axis Asset Management Company',
    aliases: [
      'axis elss',
      'axis tax saver',
      'axis long term equity',
      'axis long term equity fund',
    ],
  },
  // Kotak
  {
    canonical_name: 'Kotak Bluechip Fund',
    amc_name: 'Kotak Mahindra Asset Management Company',
    aliases: [
      'kotak bluechip',
      'kotak blue chip',
      'kotak large cap fund',
      'kotak 50',
    ],
  },
  {
    canonical_name: 'Kotak Emerging Equity Fund',
    amc_name: 'Kotak Mahindra Asset Management Company',
    aliases: [
      'kotak emerging equity',
      'kotak mid cap',
      'kotak emerging equity fund',
    ],
  },
  // Nippon India
  {
    canonical_name: 'Nippon India Large Cap Fund',
    amc_name: 'Nippon India Asset Management Company',
    aliases: [
      'nippon large cap',
      'nippon india large cap',
      'nippon india large cap fund',
      'reliance large cap',
    ],
  },
  {
    canonical_name: 'Nippon India Small Cap Fund',
    amc_name: 'Nippon India Asset Management Company',
    aliases: [
      'nippon small cap',
      'nippon india small cap',
      'nippon india small cap fund',
      'reliance small cap',
    ],
  },
  // Mirae Asset
  {
    canonical_name: 'Mirae Asset Large Cap Fund',
    amc_name: 'Mirae Asset Investment Managers India',
    aliases: [
      'mirae large cap',
      'mirae asset large cap',
      'mirae asset large cap fund',
      'mirae asset india opportunities',
    ],
  },
  {
    canonical_name: 'Mirae Asset Emerging Bluechip Fund',
    amc_name: 'Mirae Asset Investment Managers India',
    aliases: [
      'mirae emerging bluechip',
      'mirae asset emerging bluechip',
      'mirae large and mid cap',
      'mirae asset emerging bluechip fund',
    ],
  },
  // Parag Parikh
  {
    canonical_name: 'Parag Parikh Flexi Cap Fund',
    amc_name: 'PPFAS Mutual Fund',
    aliases: [
      'parag parikh flexi cap',
      'parag parikh flexi cap fund',
      'ppfas flexi cap',
      'ppfas long term equity',
      'parag parikh long term equity',
    ],
  },
  // DSP
  {
    canonical_name: 'DSP Midcap Fund',
    amc_name: 'DSP Investment Managers',
    aliases: [
      'dsp midcap',
      'dsp mid cap',
      'dsp midcap fund',
      'dsp mid cap fund',
    ],
  },
  {
    canonical_name: 'DSP Small Cap Fund',
    amc_name: 'DSP Investment Managers',
    aliases: [
      'dsp small cap',
      'dsp small cap fund',
      'dsp micro cap fund',
    ],
  },
  // Franklin Templeton
  {
    canonical_name: 'Franklin India Prima Fund',
    amc_name: 'Franklin Templeton Asset Management India',
    aliases: [
      'franklin prima',
      'franklin india prima',
      'franklin india prima fund',
      'franklin mid cap',
    ],
  },
  {
    canonical_name: 'Franklin India Smaller Companies Fund',
    amc_name: 'Franklin Templeton Asset Management India',
    aliases: [
      'franklin smaller companies',
      'franklin india smaller companies',
      'franklin small cap',
    ],
  },
  // UTI
  {
    canonical_name: 'UTI Nifty 50 Index Fund',
    amc_name: 'UTI Asset Management Company',
    aliases: [
      'uti nifty',
      'uti nifty 50',
      'uti nifty 50 index',
      'uti nifty 50 index fund',
      'uti index fund',
    ],
  },
  {
    canonical_name: 'UTI Flexi Cap Fund',
    amc_name: 'UTI Asset Management Company',
    aliases: [
      'uti flexi cap',
      'uti flexi cap fund',
      'uti equity fund',
    ],
  },
]

// Plan/option suffixes to strip before matching
const PLAN_SUFFIXES = [
  /\s*-?\s*(direct|regular)\s+plan\b/gi,
  /\s*-?\s*(growth|idcw|dividend)\s*(option|plan)?\b/gi,
  /\s*-?\s*(direct|regular)\b(?!\s+\w+\s+fund)/gi,
]

// Common abbreviation expansions
const ABBREVIATION_MAP: Array<[RegExp, string]> = [
  [/\babsl\b/gi, 'aditya birla sun life'],
  [/\bab\s+(?=sun\s+life|large|mid|small|flexi|multi|elss)/gi, 'aditya birla '],
  [/\bippfas\b/gi, 'parag parikh'],
]

function normalize(text: string): string {
  let s = text.toLowerCase().trim()
  // Expand abbreviations
  for (const [pattern, expansion] of ABBREVIATION_MAP) {
    s = s.replace(pattern, expansion)
  }
  // Strip plan/option suffixes
  for (const suffix of PLAN_SUFFIXES) {
    s = s.replace(suffix, '')
  }
  return s.replace(/\s+/g, ' ').trim()
}

function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter(t => t.length >= 2)
}

function jaccardSimilarity(a: string[], b: string[]): number {
  const setA = new Set(a)
  const setB = new Set(b)
  let intersection = 0
  for (const t of setA) if (setB.has(t)) intersection++
  const union = new Set([...setA, ...setB]).size
  return union === 0 ? 0 : intersection / union
}

function queryPrecision(queryTokens: string[], aliasTokens: string[]): number {
  if (queryTokens.length === 0) return 0
  const aliasSet = new Set(aliasTokens)
  const matches = queryTokens.filter(t => aliasSet.has(t)).length
  return matches / queryTokens.length
}

export class FundNameResolver {
  private readonly registry: FundEntry[]

  constructor(registry: FundEntry[] = FUND_REGISTRY) {
    this.registry = registry
  }

  resolve(input: string): ResolvedFund | null {
    if (!input?.trim()) return null

    const normalized = normalize(input)
    const inputTokens = tokenize(normalized)

    let bestMatch: { entry: FundEntry; confidence: number } | null = null

    for (const entry of this.registry) {
      for (const alias of entry.aliases) {
        const normalizedAlias = normalize(alias)

        // Exact normalized match
        if (normalized === normalizedAlias) {
          return this.toResolvedFund(entry, 1.0)
        }

        // Check if normalized input starts with alias (prefix match)
        if (normalized.startsWith(normalizedAlias) || normalizedAlias.startsWith(normalized)) {
          const confidence = normalized.length >= normalizedAlias.length
            ? normalizedAlias.length / normalized.length
            : normalized.length / normalizedAlias.length
          const boosted = Math.min(0.98, confidence + 0.1)
          if (!bestMatch || boosted > bestMatch.confidence) {
            bestMatch = { entry, confidence: boosted }
          }
          continue
        }

        // Token-based similarity
        const aliasTokens = tokenize(normalizedAlias)
        const jaccard = jaccardSimilarity(inputTokens, aliasTokens)
        const precision = queryPrecision(inputTokens, aliasTokens)

        // Score: weighted combination of jaccard and precision
        const score = 0.4 * jaccard + 0.6 * precision

        if (score >= 0.5 && (!bestMatch || score > bestMatch.confidence)) {
          bestMatch = { entry, confidence: score }
        }
      }
    }

    if (bestMatch) {
      return this.toResolvedFund(bestMatch.entry, Math.min(0.97, bestMatch.confidence))
    }

    return null
  }

  private toResolvedFund(entry: FundEntry, confidence: number): ResolvedFund {
    return {
      canonical_name: entry.canonical_name,
      amc_name: entry.amc_name,
      aliases: entry.aliases,
      match_confidence: confidence,
    }
  }

  /** Return all canonical names (useful for testing / admin) */
  listFunds(): string[] {
    return this.registry.map(e => e.canonical_name)
  }
}
