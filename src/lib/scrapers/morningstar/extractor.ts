import { load } from 'cheerio'
import type { RawExtractedData, RawHolding, RawSectorAllocation } from '../../types/scraper'
import { logger } from '../../logger'

export function extractMorningstar(html: string): RawExtractedData {
  const $ = load(html)

  // ── Fund name (clean, no ISIN suffix) ────────────────────────────────────
  const fund_name = (() => {
    const clean = $('#ctl00_ContentPlaceHolder1_ucQuoteHeader_lblFundname').text().trim()
    if (clean) return clean
    // Fallback: strip ISIN from h1
    const isin = $('#ctl00_ContentPlaceHolder1_ucQuoteHeader_lblISIN').text().trim()
    return $('h1').first().text().replace(isin, '').replace(/\s+/g, ' ').trim() || null
  })()

  // ── sal-dp-pair lookup map ────────────────────────────────────────────────
  // The Morningstar overview page exposes all quick-stats as .sal-dp-pair elements:
  // <div class="sal-dp-pair"><div class="sal-dp-name">NAV</div><div class="sal-dp-value">22.20</div></div>
  const dp: Record<string, string> = {}
  $('.sal-dp-pair').each((_, el) => {
    const name = $(el).find('.sal-dp-name').first().text().trim()
    const val = $(el).find('.sal-dp-value').first().text().replace(/\s+/g, ' ').trim()
    if (name && !(name in dp)) dp[name] = val
  })

  // ── AMC name ──────────────────────────────────────────────────────────────
  const amc_name = (() => {
    const keywords = $('meta[name="keywords"]').attr('content') || ''
    const parts = keywords.split(',').map(s => s.trim()).filter(Boolean)
    // AMC name typically appears as the 3rd keyword and contains "asset management" or "management"
    const amcPart = parts.find(p =>
      /asset management|funds management|management company/i.test(p) &&
      !/mutual fund overview|mutual fund portfolio|mutual fund performance/i.test(p),
    )
    if (amcPart) return amcPart.replace(/\b\w/g, c => c.toUpperCase())
    return null
  })()

  // ── Category ──────────────────────────────────────────────────────────────
  const category = dp['Category'] || null

  // ── Fund type ─────────────────────────────────────────────────────────────
  const fund_type = dp['Status'] === 'Open' ? 'Open-ended' :
    dp['Status'] === 'Closed' ? 'Close-ended' : null

  // ── Risk level ────────────────────────────────────────────────────────────
  // Not surfaced in the Overview page
  const risk_level = null

  // ── NAV ───────────────────────────────────────────────────────────────────
  const nav_text = dp['NAV'] || null

  // ── AUM ───────────────────────────────────────────────────────────────────
  const aum_text = dp['Total Assets'] || null

  // ── Expense ratio ─────────────────────────────────────────────────────────
  const expense_ratio_text =
    dp['Monthly Net Expense Ratio'] ||
    dp['Annual Report Net Expense Ratio'] ||
    null

  // ── Exit load ─────────────────────────────────────────────────────────────
  // dp['Load'] only says "Deferred"/"None", not the actual percentage
  const exit_load_text = null

  // ── Fund manager ──────────────────────────────────────────────────────────
  const fund_manager = null

  // ── Launch date ───────────────────────────────────────────────────────────
  const launch_date_text = dp['Inception Date'] || null

  // ── Benchmark ─────────────────────────────────────────────────────────────
  const benchmark = null

  // ── Minimum investment ────────────────────────────────────────────────────
  const minimum_investment_text = dp['Min. Initial Investment'] || null
  const minimum_sip_text = null

  // ── Returns ───────────────────────────────────────────────────────────────
  const { return_1y_text, return_3y_text, return_5y_text } = extractReturns($)

  // ── Top holdings ──────────────────────────────────────────────────────────
  const top_holdings_raw = extractTopHoldings($)

  // ── Sector allocation ─────────────────────────────────────────────────────
  const sector_allocation_raw = extractSectorAllocation($)

  // ── Asset allocation ──────────────────────────────────────────────────────
  const asset_allocation_raw = extractAssetAllocation($)

  // ── Fund description ──────────────────────────────────────────────────────
  const fund_description =
    $('[class*="medalist-summary"], .sal-mip-medalist-content-card__report-content')
      .first().text().replace(/\s+/g, ' ').trim() || null

  // ── FAQ / tax / objective — not in Overview page ──────────────────────────
  const fund_objective = null
  const investment_strategy = null
  const tax_information = null
  const faq_raw: Array<{ question: string; answer: string }> = []

  logger.debug('Morningstar extraction complete', {
    fund_name,
    amc_name,
    nav_text,
    aum_text,
    category,
    holdings: top_holdings_raw.length,
    sector_count: sector_allocation_raw.length,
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

function extractReturns($: ReturnType<typeof load>): {
  return_1y_text: string | null
  return_3y_text: string | null
  return_5y_text: string | null
} {
  // 1yr trailing return — first `.total-return-one-year` cell
  const return_1y_text = $('.total-return-one-year').first().text().trim() || null

  // Calendar-year returns from Table 0 (Annual Returns section)
  // Row 0: headers = ['', '2016', '2017', ..., 'YTD']
  // Row 1: fund    = ['Investment', '—', '—', ..., '-3.81']
  let return_3y_text: string | null = null
  let return_5y_text: string | null = null

  const calTable = $('table').eq(0)
  const headerCells: string[] = []
  calTable.find('tr').first().find('th, td').each((_, el) => {
    headerCells.push($(el).text().trim())
  })

  const valueCells: string[] = []
  calTable.find('tr').eq(1).find('td').each((_, el) => {
    valueCells.push($(el).text().trim())
  })

  if (headerCells.length > 1 && valueCells.length > 1) {
    const yearMap: Record<string, string> = {}
    // headerCells[0]='' valueCells[0]='Investment', so align from index 1
    for (let i = 1; i < headerCells.length && i < valueCells.length; i++) {
      const yr = headerCells[i]
      const ret = valueCells[i]
      if (yr && yr !== 'YTD' && ret && ret !== '—') yearMap[yr] = ret
    }

    const currentYear = new Date().getFullYear()
    const buildSummary = (years: number): string | null => {
      const entries = Array.from({ length: years }, (_, k) => String(currentYear - 1 - k))
        .filter(y => yearMap[y])
        .map(y => `${y}: ${yearMap[y]}%`)
      return entries.length > 0 ? entries.join(', ') : null
    }

    return_3y_text = buildSummary(3)
    return_5y_text = buildSummary(5)
  }

  return { return_1y_text, return_3y_text, return_5y_text }
}

function extractTopHoldings($: ReturnType<typeof load>): RawHolding[] {
  // Table 3 = equity holdings. Each data row: <th>=name, <td[0]>=weight%, <td[10]>=sector
  const holdings: RawHolding[] = []
  $('table').eq(3).find('tr').slice(1).each((_, row) => {
    const name = $(row).find('th').first().text().replace(/\s+/g, ' ').trim()
    const tds = $(row).find('td')
    if (!name || tds.length < 1) return
    const pct = tds.eq(0).text().trim()
    const sector = tds.length > 10 ? tds.eq(10).text().trim() : null
    if (/[\d.]+/.test(pct)) {
      holdings.push({ name, percentage_text: pct, sector: sector || null })
    }
  })
  return holdings.slice(0, 15)
}

function extractSectorAllocation($: ReturnType<typeof load>): RawSectorAllocation[] {
  // Aggregate sector weights from holdings table: <th>=name, <td[0]>=weight, <td[10]>=sector
  const sectorMap: Record<string, number> = {}
  $('table').eq(3).find('tr').slice(1).each((_, row) => {
    const tds = $(row).find('td')
    if (tds.length <= 10) return
    const sector = tds.eq(10).text().trim()
    const pct = parseFloat(tds.eq(0).text())
    if (sector && !isNaN(pct)) {
      sectorMap[sector] = (sectorMap[sector] || 0) + pct
    }
  })
  return Object.entries(sectorMap)
    .map(([sector, pct]) => ({ sector, percentage_text: pct.toFixed(2) }))
    .sort((a, b) => parseFloat(b.percentage_text) - parseFloat(a.percentage_text))
}

function extractAssetAllocation($: ReturnType<typeof load>): {
  equity_text: string | null
  debt_text: string | null
  cash_text: string | null
  other_text: string | null
} {
  // Table 1 = asset allocation. Each data row: <th>=asset class, <td[0]>=Investment %
  const alloc: Record<string, string> = {}
  $('table').eq(1).find('tr').slice(1).each((_, row) => {
    const label = $(row).find('th').first().text().trim().toLowerCase()
    const tds = $(row).find('td')
    if (!label || tds.length < 1) return
    const val = tds.eq(0).text().trim()
    if (!val || !/[\d.]+/.test(val)) return
    if (label.includes('equity')) alloc['equity'] = val
    else if (label.includes('fixed') || label.includes('bond') || label.includes('debt')) alloc['debt'] = val
    else if (label.includes('cash')) alloc['cash'] = val
  })
  return {
    equity_text: alloc['equity'] || null,
    debt_text: alloc['debt'] || null,
    cash_text: alloc['cash'] || null,
    other_text: null,
  }
}
