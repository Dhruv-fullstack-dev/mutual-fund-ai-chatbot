import type { SectionType } from '../types/canonical'
import type { QueryClassification, QueryType } from '../types/rag'

const GREETING_PATTERNS: RegExp[] = [
  /^(hi|hello|hey|howdy)\b/i,
  /^good\s+(morning|afternoon|evening|day)\b/i,
  /^(thanks|thank\s+you|ty|thx)\b/i,
  /^(bye|goodbye|see\s+you|cya)\b/i,
  /^(great|awesome|perfect|nice)\s*(!|$)/i,
]

// Terms that strongly indicate a non-financial domain
const OUT_OF_DOMAIN_PATTERNS: RegExp[] = [
  /\b(cricket|football|soccer|tennis|badminton|hockey|ipl|world\s+cup|match|innings|wicket|batting|bowling|player|team|score)\b/i,
  /\b(weather|temperature|rain|forecast|humidity|climate|monsoon)\b/i,
  /\b(recipe|cook(ing)?|food|restaurant|meal|dish|ingredient|cuisine)\b/i,
  /\b(movie|film|actor|actress|cinema|bollywood|hollywood|ott|series|episode|season)\b/i,
  /\b(bitcoin|ethereum|crypto(currency)?|nft|blockchain|token|defi|web3)\b/i,
  /\b(political(ly)?|election|vote|voting|minister|parliament|government|party|BJP|Congress|AAP|prime\s+minister|\bPM\b)\b/i,
  /\b(doctor|hospital|medicine|disease|treatment|symptom|diagnosis|surgery|covid|virus|vaccine)\b/i,
  /\b(horoscope|astrology|zodiac|rashi|kundali)\b/i,
  /\b(python|javascript|typescript|java\b|kotlin|swift|golang|rust|ruby|php|html\b|css\b|sql\b|programming|coding|algorithm|debug|compile|runtime|syntax)\b/i,
]

// Terms that strongly indicate a mutual fund / financial domain
const FUND_TERM_PATTERNS: RegExp[] = [
  /\b(mutual\s+fund|fund|nav|net\s+asset\s+value)\b/i,
  /\b(expense\s+ratio|exit\s+load|entry\s+load|tER)\b/i,
  /\b(sip|systematic\s+investment|lump\s+sum|lumpsump)\b/i,
  /\b(amc|asset\s+management)\b/i,
  /\b(equity|debt|hybrid|elss|liquid|overnight|arbitrage|balanced)\b/i,
  /\b(flexi\s+cap|multi\s+cap|large\s+cap|mid\s+cap|small\s+cap|micro\s+cap)\b/i,
  /\b(returns?|cagr|xirr|absolute\s+return|annualised)\b/i,
  /\b(portfolio|holding|sector\s+allocation|asset\s+allocation)\b/i,
  /\b(aum|fund\s+size|corpus)\b/i,
  /\b(benchmark|nifty\s+50|sensex|bse|nse)\b(?!.*cricket)/i,
  /\b(investment|invest|redeem|redemption|folio|units?)\b/i,
  /\b(dividend|idcw|growth\s+option|regular\s+plan|direct\s+plan)\b/i,
  /\b(fund\s+manager|fund\s+house|risk\s+(level|rating)|riskometer)\b/i,
  /\b(sbi|hdfc|icici\s*(prudential)?|axis|kotak|nippon\s*(india)?|dsp|franklin|mirae|uti|canara|pgim|invesco|tata|sundaram|edelweiss|navi)\b/i,
  /\b(aditya\s+birla|absl|birla\s+sun\s+life)\b/i,
  /\b(parag\s+parikh|ppfas)\b/i,
  /\b(section\s+80c|tax\s+(saving|saver|benefit)|long\s+term\s+capital\s+gain|ltcg|stcg)\b/i,
]

// Follow-up signal words at the start of a query
const FOLLOW_UP_STARTERS = /^(what\s+about|and\s+(what|the|about)?|tell\s+me\s+more|explain\s+(more|further)|more\s+(about|details?)|why\s+is|how\s+about|also\s+(what|tell)|can\s+you\s+elaborate)\b/i

// Section type detection map
const SECTION_PATTERNS: Array<{ pattern: RegExp; section: SectionType }> = [
  { pattern: /\b(objective|goal|purpose|aim|why\s+invest)\b/i, section: 'fund_objective' },
  { pattern: /\b(holding|stock|company|portfolio\s+composition|top\s+\d+\s+(stocks?|holdings?))\b/i, section: 'holdings' },
  { pattern: /\b(returns?|cagr|performance|past\s+performance|1[- ]?yr?|3[- ]?yr?|5[- ]?yr?|annuali[sz]ed)\b/i, section: 'returns' },
  { pattern: /\b(expense\s+ratio|exit\s+load|risk(y|ometer)?|cost|charges?|volatile|volatility)\b/i, section: 'risk_information' },
  { pattern: /\b(asset\s+(allocation|mix)|equity\s+%|debt\s+%|cash\s+%|allocation)\b/i, section: 'asset_allocation' },
  { pattern: /\b(tax|elss|section\s+80c|capital\s+gain|ltcg|stcg|tax\s+saving)\b/i, section: 'tax_information' },
  { pattern: /\b(faq|(how\s+(to\s+|do\s+i\s+|can\s+i\s+)?(invest|redeem|withdraw|start))|can\s+i|minimum\s+(sip|investment))\b/i, section: 'faq' },
  { pattern: /\b(manager|aum|fund\s+size|launch|inception|nfo|benchmark|category)\b/i, section: 'fund_details' },
]

// Known AMC name fragments for fund name extraction
const AMC_FRAGMENTS: RegExp[] = [
  /aditya\s+birla(?:\s+sun\s+life)?/i,
  /sbi/i,
  /hdfc/i,
  /icici\s*prudential/i,
  /icici/i,
  /axis/i,
  /kotak/i,
  /nippon\s*india/i,
  /nippon/i,
  /dsp/i,
  /franklin\s*templeton/i,
  /franklin/i,
  /mirae\s*asset/i,
  /mirae/i,
  /uti/i,
  /canara\s*robeco/i,
  /canara/i,
  /pgim/i,
  /invesco/i,
  /tata/i,
  /sundaram/i,
  /edelweiss/i,
  /navi/i,
  /parag\s+parikh/i,
  /ppfas/i,
  /absl/i,
]

export function detectFundName(query: string): string | null {
  for (const pattern of AMC_FRAGMENTS) {
    const match = query.match(pattern)
    if (!match) continue
    const startIdx = query.toLowerCase().indexOf(match[0].toLowerCase())
    // Capture up to 8 words from the match start
    const words = query.slice(startIdx).split(/\s+/).slice(0, 8)
    // Try to terminate at "fund" or "scheme"
    const termIdx = words.findIndex(w => /^fund(s)?$|^scheme(s)?$/i.test(w))
    const phrase = termIdx >= 0
      ? words.slice(0, termIdx + 1).join(' ')
      : words.slice(0, 4).join(' ')
    return phrase.trim().replace(/[?!.,;:]+$/, '')
  }
  // Fallback: look for pattern like "X Fund" in the query
  const m = query.match(/\b([\w\s\-]{3,40}?)\s+fund\b/i)
  if (m) return m[0].trim().replace(/[?!.,;:]+$/, '')
  return null
}

export function detectSectionType(query: string): SectionType | null {
  for (const { pattern, section } of SECTION_PATTERNS) {
    if (pattern.test(query)) return section
  }
  return null
}

export function classifyQuery(query: string): QueryClassification {
  const trimmed = query.trim()

  if (!trimmed) {
    return {
      type: 'out_of_domain',
      confidence: 1,
      detected_fund_name: null,
      detected_section_type: null,
      is_refusal: true,
    }
  }

  // 1. Greeting check
  for (const pattern of GREETING_PATTERNS) {
    if (pattern.test(trimmed)) {
      return {
        type: 'greeting',
        confidence: 0.95,
        detected_fund_name: null,
        detected_section_type: null,
        is_refusal: false,
      }
    }
  }

  // 2. Score each domain
  let outOfDomainHits = 0
  for (const pattern of OUT_OF_DOMAIN_PATTERNS) {
    if (pattern.test(trimmed)) outOfDomainHits++
  }

  let fundTermHits = 0
  for (const pattern of FUND_TERM_PATTERNS) {
    if (pattern.test(trimmed)) fundTermHits++
  }

  // 3. Out-of-domain: signals present and no fund signals
  if (outOfDomainHits > 0 && fundTermHits === 0) {
    return {
      type: 'out_of_domain',
      confidence: Math.min(0.95, 0.6 + outOfDomainHits * 0.1),
      detected_fund_name: null,
      detected_section_type: null,
      is_refusal: true,
    }
  }

  const detectedFundName = detectFundName(trimmed)
  const detectedSectionType = detectSectionType(trimmed)

  // 4. Follow-up: short query that starts with follow-up words
  // Fund terms are allowed — "What about returns?" is still a follow-up
  const wordCount = trimmed.split(/\s+/).length
  if (wordCount <= 6 && FOLLOW_UP_STARTERS.test(trimmed)) {
    return {
      type: 'follow_up',
      confidence: 0.75,
      detected_fund_name: detectedFundName,
      detected_section_type: detectedSectionType,
      is_refusal: false,
    }
  }

  // 4b. Pronoun-reference follow-up: "What is its expense ratio?" refers to a prior fund
  // Only when no explicit fund name was detected in the query (pronoun, not name)
  const PRONOUN_REF = /\b(its|this\s+(fund|scheme)|that\s+(fund|scheme))\b/i
  if (wordCount <= 8 && PRONOUN_REF.test(trimmed) && detectedFundName === null) {
    return {
      type: 'follow_up',
      confidence: 0.75,
      detected_fund_name: null,
      detected_section_type: detectedSectionType,
      is_refusal: false,
    }
  }

  // 5. Conservative default: if no financial terms detected, refuse rather than hallucinate
  if (fundTermHits === 0) {
    return {
      type: 'out_of_domain',
      confidence: 0.6,
      detected_fund_name: null,
      detected_section_type: null,
      is_refusal: true,
    }
  }

  // 6. Default: mutual fund query
  const confidence = Math.min(0.95, 0.5 + fundTermHits * 0.1)
  return {
    type: 'mutual_fund_query',
    confidence,
    detected_fund_name: detectedFundName,
    detected_section_type: detectedSectionType,
    is_refusal: false,
  }
}

export function isOutOfDomain(classification: QueryClassification): boolean {
  return classification.is_refusal
}

export function getRefusalReason(type: QueryType): string {
  switch (type) {
    case 'out_of_domain':
      return "I can only answer questions about mutual funds. Please ask about fund details, returns, holdings, risk, or investment strategies."
    default:
      return ''
  }
}
