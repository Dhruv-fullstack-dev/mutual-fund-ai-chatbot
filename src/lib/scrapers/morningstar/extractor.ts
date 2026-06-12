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

export function extractMorningstar(html: string): RawExtractedData {
  const $ = load(html)

  // ── Fund name ─────────────────────────────────────────────────────────────
  const fund_name =
    text($('h1.heading, h1[class*="fund"], h1').first()) ||
    firstMatch(html, [/<h1[^>]*class="[^"]*heading[^"]*"[^>]*>(.*?)<\/h1>/i]) ||
    null

  // ── AMC name ──────────────────────────────────────────────────────────────
  const amc_name =
    text($('[class*="issuer"], [class*="amc-name"], .col-fundIssuer').first()) ||
    firstMatch(html, [/Issuer[^:]*:\s*<[^>]*>([^<]{2,60})/i, /AMC[^:]*:\s*([A-Z][^<\n]{2,60})/i]) ||
    null

  // ── Category ──────────────────────────────────────────────────────────────
  const category =
    text($('[class*="category"], .col-fundType, [class*="fund-category"]').first()) ||
    firstMatch(html, [/Category[^:]*:\s*<[^>]*>([^<]{2,60})/i, /Fund Category[^:]*:\s*([A-Z][^<\n]{2,60})/i]) ||
    null

  // ── Fund type ─────────────────────────────────────────────────────────────
  const fund_type_raw = firstMatch(html, [/Open[- ]End/i, /Close[- ]End/i])
  const fund_type = fund_type_raw
    ? html.match(/Open[- ]End/i)
      ? 'Open-ended'
      : 'Close-ended'
    : null

  // ── Risk level ────────────────────────────────────────────────────────────
  const risk_level = firstMatch(html, [
    /Risk\s*Level[^:]*:\s*<[^>]*>([^<]{2,40})/i,
    /Risk[^:]*:\s*(Very High|Moderately High|Moderately Low|High|Moderate|Low)\b/i,
    /(Very High|Moderately High|Moderately Low|High|Moderate|Low)\s+Risk/i,
  ])

  // ── NAV ───────────────────────────────────────────────────────────────────
  const nav_text =
    text($('[class*="nav"], [id*="nav"], .sal-nav-value').first()) ||
    firstMatch(html, [/NAV[^:]*:\s*(?:INR|₹|Rs\.?)?\s*([\d,.]+)/i, /(?:INR|₹|Rs\.?)\s*([\d,.]+)\s*(?:NAV|as on)/i])

  // ── AUM ───────────────────────────────────────────────────────────────────
  const aum_text =
    text($('[class*="aum"], [class*="assets-under"], .col-fundNetAssets').first()) ||
    firstMatch(html, [
      /(?:AUM|Net Assets|Assets)[^:]*:\s*(?:INR|₹|Rs\.?)?\s*([\d,.]+\s*(?:Cr|Crore)?)/i,
    ])

  // ── Expense ratio ─────────────────────────────────────────────────────────
  const expense_ratio_text = firstMatch(html, [
    /expense\s+ratio[^:]*:\s*([\d.]+\s*%)/i,
    /Total\s+Expense\s+Ratio[^:]*:\s*([\d.]+\s*%)/i,
  ])

  // ── Exit load ─────────────────────────────────────────────────────────────
  const exit_load_text = firstMatch(html, [/exit\s+load[^:]*:\s*([^<\n]{3,80})/i])

  // ── Fund manager ──────────────────────────────────────────────────────────
  const fund_manager =
    text($('[class*="manager"], [class*="fund-manager"], .sal-manager-name').first()) ||
    firstMatch(html, [
      /Fund\s*Manager[^:]*:\s*([A-Z][a-z]+(?:\s+[A-Z][a-z]+){1,3})/,
      /Managed\s*by[^:]*:\s*([A-Z][a-z]+(?:\s+[A-Z][a-z]+){1,3})/,
    ])

  // ── Launch date ───────────────────────────────────────────────────────────
  const launch_date_text = firstMatch(html, [
    /(?:Inception|Launch)\s*Date[^:]*:\s*([\w]+ \d{1,2},?\s*\d{4})/i,
    /(?:Inception|Launch)\s*Date[^:]*:\s*(\d{1,2}[-\/]\d{2}[-\/]\d{4})/i,
    /(\d{2}[-\/]\d{2}[-\/]\d{4})\s*(?:inception|launch)/i,
  ])

  // ── Benchmark ─────────────────────────────────────────────────────────────
  const benchmark = firstMatch(html, [
    /Benchmark[^:]*:\s*<[^>]*>([^<]{3,80})/i,
    /Benchmark[^:]*:\s*([A-Z][^<\n]{3,80})/i,
  ])

  // ── Minimum investment ────────────────────────────────────────────────────
  const minimum_sip_text = firstMatch(html, [
    /SIP[^:]*:\s*(?:INR|₹|Rs\.?)?\s*([\d,]+)/i,
    /Minimum\s+SIP[^:]*:\s*(?:INR|₹|Rs\.?)?\s*([\d,]+)/i,
  ])
  const minimum_investment_text = firstMatch(html, [
    /Minimum\s+(?:Investment|Lumpsum)[^:]*:\s*(?:INR|₹|Rs\.?)?\s*([\d,]+)/i,
    /Min\.?\s+Investment[^:]*:\s*(?:INR|₹|Rs\.?)?\s*([\d,]+)/i,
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
  const fund_objective =
    text($('[class*="objective"], [class*="fund-objective"], #fundObjective').first()) ||
    firstMatch(html, [
      /Investment\s+Objective[^:]*:\s*<[^>]*>([^<]{20,600})/is,
      /Investment\s+Objective[^:]*:\s*([A-Z][^<]{20,600})/is,
    ])

  // ── Investment strategy ───────────────────────────────────────────────────
  const investment_strategy = firstMatch(html, [
    /Investment\s+Strategy[^:]*:\s*<[^>]*>([^<]{20,600})/is,
    /Investment\s+Strategy[^:]*:\s*([A-Z][^<]{20,600})/is,
  ])

  // ── Fund description ──────────────────────────────────────────────────────
  const fund_description =
    text($('[class*="description"], [class*="about"], .fundDesc').first()) || null

  // ── FAQ ───────────────────────────────────────────────────────────────────
  const faq_raw = extractFaq($)

  // ── Tax information ───────────────────────────────────────────────────────
  const tax_information = firstMatch(html, [
    /Tax[^:]*:\s*([^<]{20,400})/i,
    /LTCG[^<]{10,200}/i,
  ])

  logger.debug('Morningstar extraction complete', {
    fund_name,
    nav_text,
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
    fund_objective: fund_objective || null,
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

function extractReturns(
  $: ReturnType<typeof load>,
  html: string,
): { return_1y_text: string | null; return_3y_text: string | null; return_5y_text: string | null } {
  // Morningstar uses trailing return tables with standardized column IDs
  const returnMap: Record<string, string> = {}
  $('[id*="return1"], [id*="return3"], [id*="return5"], [class*="trailing-return"] td').each(
    (_, el) => {
      const id = $(el).attr('id') ?? ''
      const val = text($(el))
      if (id.includes('1')) returnMap['1y'] = val
      else if (id.includes('3')) returnMap['3y'] = val
      else if (id.includes('5')) returnMap['5y'] = val
    },
  )

  return {
    return_1y_text:
      returnMap['1y'] ?? firstMatch(html, [/1\s*(?:Year|Yr)[^%\d]*(\-?[\d.]+\s*%)/i]),
    return_3y_text:
      returnMap['3y'] ?? firstMatch(html, [/3\s*(?:Year|Yr)[^%\d]*(\-?[\d.]+\s*%)/i]),
    return_5y_text:
      returnMap['5y'] ?? firstMatch(html, [/5\s*(?:Year|Yr)[^%\d]*(\-?[\d.]+\s*%)/i]),
  }
}

function extractTopHoldings($: ReturnType<typeof load>): RawHolding[] {
  const holdings: RawHolding[] = []

  // Morningstar uses a dedicated portfolio section
  $('[id*="portfolio"] tr, [class*="holding"] tr, table[class*="stock"] tr').each((i, row) => {
    if (i === 0) return
    const cells = $(row).find('td')
    if (cells.length < 2) return
    const name = text(cells.eq(0))
    const sector = cells.length > 2 ? text(cells.eq(1)) : null
    const pct = text(cells.eq(cells.length - 1))
    if (name && pct.match(/[\d.]+/)) {
      holdings.push({ name, percentage_text: pct, sector })
    }
  })

  if (holdings.length === 0) {
    $('[class*="portfolio-item"], [class*="holding-row"]').each((_, el) => {
      const name = text($(el).find('[class*="name"], td').first())
      const pct = text($(el).find('[class*="weight"], [class*="percent"]').first())
      if (name && pct.match(/[\d.]+/)) {
        holdings.push({ name, percentage_text: pct, sector: null })
      }
    })
  }

  return holdings.slice(0, 20)
}

function extractSectorAllocation($: ReturnType<typeof load>): RawSectorAllocation[] {
  const sectors: RawSectorAllocation[] = []

  $('[class*="sector"] tr, [id*="sector"] tr').each((i, row) => {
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
  // Morningstar asset allocation table
  const allocationMap: Record<string, string> = {}
  $('[class*="asset-allocation"] tr, [class*="assetAllocation"] tr').each((_, row) => {
    const cells = $(row).find('td')
    if (cells.length >= 2) {
      const label = text(cells.eq(0)).toLowerCase()
      const val = text(cells.eq(cells.length - 1))
      if (val.match(/[\d.]+/)) {
        if (label.includes('stock') || label.includes('equity')) allocationMap['equity'] = val
        else if (label.includes('bond') || label.includes('debt')) allocationMap['debt'] = val
        else if (label.includes('cash')) allocationMap['cash'] = val
        else allocationMap['other'] = val
      }
    }
  })

  return {
    equity_text: allocationMap['equity'] ?? firstMatch(html, [/(?:Equity|Stock)[^%\d]*(\d+(?:\.\d+)?%)/i]),
    debt_text: allocationMap['debt'] ?? firstMatch(html, [/(?:Debt|Bond)[^%\d]*(\d+(?:\.\d+)?%)/i]),
    cash_text: allocationMap['cash'] ?? firstMatch(html, [/Cash[^%\d]*(\d+(?:\.\d+)?%)/i]),
    other_text: allocationMap['other'] ?? firstMatch(html, [/Others?[^%\d]*(\d+(?:\.\d+)?%)/i]),
  }
}

function extractFaq($: ReturnType<typeof load>): Array<{ question: string; answer: string }> {
  const faq: Array<{ question: string; answer: string }> = []

  $('details, [class*="faq-item"], [class*="accordion-item"]').each((_, el) => {
    const question = text($(el).find('summary, [class*="question"], [class*="title"]').first())
    const answer = text($(el).find('[class*="answer"], [class*="content"], p').first())
    if (question && answer) faq.push({ question, answer })
  })

  return faq
}
