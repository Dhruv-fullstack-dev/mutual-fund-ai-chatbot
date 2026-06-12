import { load } from 'cheerio'
import type { RawExtractedData, RawHolding, RawSectorAllocation } from '../../types/scraper'
import { logger } from '../../logger'

function text($el: ReturnType<ReturnType<typeof load>>): string {
  return $el.text().replace(/\s+/g, ' ').trim()
}

function firstMatch(html: string, patterns: RegExp[]): string | null {
  for (const pattern of patterns) {
    const m = pattern.exec(html)
    if (m?.[1]) return m[1].trim()
  }
  return null
}

export function extractValueResearch(html: string): RawExtractedData {
  const $ = load(html)

  // ── Fund name ─────────────────────────────────────────────────────────────
  const fund_name =
    text($('h1').first()) ||
    firstMatch(html, [/<h1[^>]*>(.*?)<\/h1>/i]) ||
    null

  // ── AMC name — derived from fund name or breadcrumb ──────────────────────
  const breadcrumb = text($('.breadcrumb, nav[aria-label="breadcrumb"], .fund-breadcrumb').first())
  const amc_name = extractAmcName(fund_name, breadcrumb)

  // ── Category ──────────────────────────────────────────────────────────────
  const category = extractCategory($, breadcrumb)

  // ── Fund type ─────────────────────────────────────────────────────────────
  const fund_type = firstMatch(html, [/Open[- ]Ended/i, /Close[- ]Ended/i, /Interval/i])
    ? html.match(/Open[- ]Ended/i)
      ? 'Open-ended'
      : html.match(/Close[- ]Ended/i)
        ? 'Close-ended'
        : 'Interval'
    : null

  // ── Risk level ────────────────────────────────────────────────────────────
  const risk_level = firstMatch(html, [
    /riskometer[^>]*>.*?(Very High|Moderately High|Moderately Low|High|Moderate|Low)/is,
    /(Very High|Moderately High|Moderately Low|High|Moderate|Low)\s*Risk/i,
  ])

  // ── NAV ───────────────────────────────────────────────────────────────────
  const nav_text = extractNav($, html)

  // ── AUM ───────────────────────────────────────────────────────────────────
  const aum_text = extractAum($, html)

  // ── Expense ratio ─────────────────────────────────────────────────────────
  const expense_ratio_text = firstMatch(html, [
    /expense\s+ratio[^:\d]*:?\s*([\d.]+\s*%)/i,
    /exp\s+ratio[^:\d]*:?\s*([\d.]+\s*%)/i,
  ])

  // ── Exit load ─────────────────────────────────────────────────────────────
  const exit_load_text = firstMatch(html, [
    /exit\s+load[^:\d]*:?\s*([^<\n]{3,60})/i,
  ])

  // ── Fund manager ──────────────────────────────────────────────────────────
  const fund_manager = extractFundManager($, html)

  // ── Launch date ───────────────────────────────────────────────────────────
  const launch_date_text = firstMatch(html, [
    /(?:launch|inception)\s*(?:date)?[^:\d]*:?\s*((?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]* \d{1,2},?\s*\d{4})/i,
    /(?:launch|inception)\s*(?:date)?[^:\d]*:?\s*(\d{1,2}[-\/]\d{2}[-\/]\d{4})/i,
    /(\d{1,2}\s+(?:January|February|March|April|May|June|July|August|September|October|November|December)\s+\d{4})/i,
  ])

  // ── Benchmark ─────────────────────────────────────────────────────────────
  const benchmark = firstMatch(html, [
    /benchmark[^:\n]*:?\s*([A-Z][^\n<]{3,60})/i,
  ])

  // ── Minimum investment ────────────────────────────────────────────────────
  const minimum_sip_text = firstMatch(html, [
    /min(?:imum)?\s+sip[^:\d]*:?\s*(₹?\s*[\d,]+)/i,
    /sip\s+min[^:\d]*:?\s*(₹?\s*[\d,]+)/i,
  ])
  const minimum_investment_text = firstMatch(html, [
    /min(?:imum)?\s+(?:lump\s+?sum|investment)[^:\d]*:?\s*(₹?\s*[\d,]+)/i,
    /one[\s-]time[^:\d]*:?\s*(₹?\s*[\d,]+)/i,
  ])

  // ── Returns ───────────────────────────────────────────────────────────────
  const { return_1y_text, return_3y_text, return_5y_text } = extractReturns($, html)

  // ── Top holdings ──────────────────────────────────────────────────────────
  const top_holdings_raw = extractTopHoldings($)

  // ── Sector allocation ─────────────────────────────────────────────────────
  const sector_allocation_raw = extractSectorAllocation($)

  // ── Asset allocation ──────────────────────────────────────────────────────
  const asset_allocation_raw = extractAssetAllocation($, html)

  // ── Fund objective ────────────────────────────────────────────────────────
  const fund_objective = firstMatch(html, [
    /investment\s+objective[^:]*:\s*<[^>]*>([^<]{20,600})/is,
    /fund\s+objective[^:]*:\s*<[^>]*>([^<]{20,600})/is,
    /investment\s+objective[^:]*:\s*([A-Z][^<]{20,600})/is,
  ])

  // ── Investment strategy ───────────────────────────────────────────────────
  const investment_strategy = firstMatch(html, [
    /investment\s+strategy[^:]*:\s*<[^>]*>([^<]{20,600})/is,
    /investment\s+approach[^:]*:\s*([A-Z][^<]{20,600})/is,
  ])

  // ── Fund description ──────────────────────────────────────────────────────
  const fund_description =
    text($('.fund-description, .about-fund, [class*="description"]').first()) || null

  // ── FAQ ───────────────────────────────────────────────────────────────────
  const faq_raw = extractFaq($)

  // ── Tax information ───────────────────────────────────────────────────────
  const tax_information = firstMatch(html, [
    /tax(?:ation)?[^:]*:\s*([^<]{20,400})/i,
    /ltcg[^<]{10,200}/i,
  ])

  logger.debug('VR extraction complete', {
    fund_name,
    nav_text,
    aum_text,
    holdings: top_holdings_raw.length,
  })

  return {
    fund_name,
    amc_name,
    category,
    fund_type,
    risk_level,
    expense_ratio_text,
    exit_load_text,
    aum_text,
    nav_text,
    fund_manager,
    launch_date_text,
    minimum_sip_text,
    minimum_investment_text,
    fund_objective,
    investment_strategy,
    top_holdings_raw,
    sector_allocation_raw,
    asset_allocation_raw,
    return_1y_text,
    return_3y_text,
    return_5y_text,
    benchmark,
    tax_information,
    fund_description,
    faq_raw,
  }
}

function extractAmcName(fundName: string | null, breadcrumb: string): string | null {
  if (!fundName) return null
  // Common AMC name patterns at start of fund name
  const amcPatterns = [
    'Aditya Birla Sun Life',
    'HDFC',
    'ICICI Prudential',
    'SBI',
    'Mirae Asset',
    'Nippon India',
    'Axis',
    'Kotak',
    'Parag Parikh',
    'UTI',
    'Franklin Templeton',
    'DSP',
    'Tata',
    'Canara Robeco',
    'Invesco India',
    'Edelweiss',
    'Motilal Oswal',
    'PPFAS',
    'Quant',
    'Bandhan',
  ]
  for (const amc of amcPatterns) {
    if (fundName.startsWith(amc)) return amc
  }
  // Breadcrumb often contains AMC
  const bcMatch = breadcrumb.match(/^([A-Z][A-Za-z\s]+?)\s*(?:>|»|\/|Mutual Fund)/i)
  return bcMatch?.[1]?.trim() ?? null
}

function extractCategory(
  $: ReturnType<typeof load>,
  breadcrumb: string,
): string | null {
  // Try breadcrumb first: "Equity > Large Cap"
  const bcMatch = breadcrumb.match(/Equity\s*[>»\/]\s*([A-Za-z\s&]+)/i)
  if (bcMatch) return `Equity > ${bcMatch[1].trim()}`

  const debtMatch = breadcrumb.match(/Debt\s*[>»\/]\s*([A-Za-z\s&]+)/i)
  if (debtMatch) return `Debt > ${debtMatch[1].trim()}`

  const hybridMatch = breadcrumb.match(/Hybrid\s*[>»\/]\s*([A-Za-z\s&]+)/i)
  if (hybridMatch) return `Hybrid > ${hybridMatch[1].trim()}`

  // Fallback: look for category element
  const catEl = $('[class*="category"], [class*="fund-type"]').first()
  return text(catEl) || null
}

function extractNav(
  $: ReturnType<typeof load>,
  html: string,
): string | null {
  // NAV often appears as "₹NNN.NN"
  const navEl = $('[class*="nav"], [class*="current-nav"], [class*="navValue"]').first()
  if (text(navEl)) return text(navEl)

  return firstMatch(html, [/₹\s*([\d,]+\.\d{2,4})\s*(?:as\s+on|NAV)/i, /NAV\s*:?\s*₹?\s*([\d,]+\.\d{2})/i])
}

function extractAum($: ReturnType<typeof load>, html: string): string | null {
  const aumEl = $('[class*="aum"], [class*="assets"]').first()
  if (text(aumEl)) return text(aumEl)

  return firstMatch(html, [
    /(?:AUM|Assets)[^:₹\d]*:?\s*₹?\s*([\d,.]+\s*Cr)/i,
    /(?:Fund Size|Corpus)[^:₹\d]*:?\s*₹?\s*([\d,.]+\s*Cr)/i,
  ])
}

function extractFundManager($: ReturnType<typeof load>, html: string): string | null {
  const managerEl = $('[class*="manager"], [class*="fund-manager"]').first()
  if (text(managerEl)) return text(managerEl)

  return firstMatch(html, [
    /Fund\s*Manager[^:]*:?\s*([A-Z][a-z]+(?:\s+[A-Z][a-z]+){1,3})/,
    /Managed\s+by[^:]*:?\s*([A-Z][a-z]+(?:\s+[A-Z][a-z]+){1,3})/,
  ])
}

function extractReturns(
  $: ReturnType<typeof load>,
  html: string,
): { return_1y_text: string | null; return_3y_text: string | null; return_5y_text: string | null } {
  // Try structured table cells with data-period attributes first
  const returnCells = $('[data-period], td.return-value, .return-cell')
  const periodMap: Record<string, string> = {}
  returnCells.each((_, el) => {
    const period = $(el).attr('data-period') ?? $(el).closest('tr').find('th').first().text()
    const val = text($(el))
    if (val) periodMap[period.toLowerCase()] = val
  })

  return {
    return_1y_text:
      periodMap['1y'] ??
      periodMap['1 year'] ??
      firstMatch(html, [/1\s*(?:Year|Yr)[^%\d]*(\-?[\d.]+\s*%)/i]),
    return_3y_text:
      periodMap['3y'] ??
      periodMap['3 year'] ??
      firstMatch(html, [/3\s*(?:Year|Yr)[^%\d]*(\-?[\d.]+\s*%)/i]),
    return_5y_text:
      periodMap['5y'] ??
      periodMap['5 year'] ??
      firstMatch(html, [/5\s*(?:Year|Yr)[^%\d]*(\-?[\d.]+\s*%)/i]),
  }
}

function extractTopHoldings($: ReturnType<typeof load>): RawHolding[] {
  const holdings: RawHolding[] = []

  // Try holdings table rows
  $('table[class*="holding"], table[class*="portfolio"], [class*="holdings"] table')
    .find('tr')
    .each((i, row) => {
      if (i === 0) return // skip header
      const cells = $(row).find('td')
      if (cells.length < 2) return
      const name = text(cells.eq(0))
      const pct = text(cells.eq(1)) || text(cells.eq(cells.length - 1))
      if (name && pct.match(/[\d.]+/)) {
        holdings.push({ name, percentage_text: pct, sector: null })
      }
    })

  // If no table found, try list items
  if (holdings.length === 0) {
    $('[class*="holding-item"], [class*="stock-item"]').each((_, el) => {
      const name = text($(el).find('[class*="name"], strong').first())
      const pct = text($(el).find('[class*="percent"], [class*="weight"]').first())
      if (name && pct.match(/[\d.]+/)) {
        holdings.push({ name, percentage_text: pct, sector: null })
      }
    })
  }

  return holdings.slice(0, 20)
}

function extractSectorAllocation($: ReturnType<typeof load>): RawSectorAllocation[] {
  const sectors: RawSectorAllocation[] = []

  $('[class*="sector"] tr, table[class*="allocation"] tr').each((i, row) => {
    if (i === 0) return
    const cells = $(row).find('td')
    if (cells.length < 2) return
    const sector = text(cells.eq(0))
    const pct = text(cells.eq(cells.length - 1))
    if (sector && pct.match(/[\d.]+/)) {
      sectors.push({ sector, percentage_text: pct })
    }
  })

  return sectors
}

function extractAssetAllocation(
  $: ReturnType<typeof load>,
  html: string,
): { equity_text: string | null; debt_text: string | null; cash_text: string | null; other_text: string | null } {
  return {
    equity_text: firstMatch(html, [/Equity[^%\d]*(\d+(?:\.\d+)?%)/i]),
    debt_text: firstMatch(html, [/Debt[^%\d]*(\d+(?:\.\d+)?%)/i]),
    cash_text: firstMatch(html, [/Cash[^%\d]*(\d+(?:\.\d+)?%)/i]),
    other_text: firstMatch(html, [/Others?[^%\d]*(\d+(?:\.\d+)?%)/i]),
  }
}

function extractFaq($: ReturnType<typeof load>): Array<{ question: string; answer: string }> {
  const faq: Array<{ question: string; answer: string }> = []

  $('[class*="faq"] .question, details summary, [class*="accordion"] .title').each((_, el) => {
    const question = text($(el))
    const answer = text($(el).next())
    if (question && answer) faq.push({ question, answer })
  })

  return faq
}
