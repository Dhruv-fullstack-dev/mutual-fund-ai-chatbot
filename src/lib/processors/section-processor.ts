import type { CanonicalFundRecord, SectionDocument, SectionType } from '../types/canonical'
import { SOURCE_PRIORITY } from '../types/canonical'
import { docId } from '../hash'

function buildMarkdown(lines: string[]): string {
  return lines.filter(l => l !== null && l !== undefined).join('\n')
}

function pct(val: number | null): string {
  return val !== null ? `${val}%` : 'N/A'
}

function rupees(val: number | null): string {
  return val !== null ? `₹${val.toLocaleString('en-IN')}` : 'N/A'
}

function makeSection(
  record: CanonicalFundRecord,
  sectionType: SectionType,
  heading: string,
  markdown: string,
  structuredData: Record<string, unknown>,
): SectionDocument {
  const id = docId(record.fund_name, record.source_name, sectionType, markdown)
  return {
    doc_id: id,
    fund_name: record.fund_name,
    amc_name: record.amc_name,
    source_name: record.source_name,
    source_url: record.source_url,
    source_priority: SOURCE_PRIORITY[record.source_name],
    section_type: sectionType,
    section_heading: heading,
    scrape_date: record.last_scraped_date,
    version: 1,
    status: 'active',
    content_markdown: markdown,
    structured_data: structuredData,
  }
}

function buildFundOverview(record: CanonicalFundRecord): SectionDocument {
  const lines = [
    `# ${record.fund_name}`,
    '',
    `**AMC:** ${record.amc_name}`,
    `**Category:** ${record.category ?? 'N/A'}`,
    `**Fund Type:** ${record.fund_type ?? 'N/A'}`,
    `**Risk Level:** ${record.risk_level ?? 'N/A'}`,
    `**NAV:** ${rupees(record.nav)}`,
    `**AUM:** ${record.aum !== null ? `₹${record.aum} Cr` : 'N/A'}`,
    `**Expense Ratio:** ${pct(record.expense_ratio)}`,
    `**Benchmark:** ${record.benchmark ?? 'N/A'}`,
    `**Fund Manager:** ${record.fund_manager ?? 'N/A'}`,
    `**Launch Date:** ${record.launch_date ?? 'N/A'}`,
    '',
    record.fund_description ? `${record.fund_description}` : '',
  ]

  return makeSection(
    record,
    'fund_overview',
    `${record.fund_name} — Overview`,
    buildMarkdown(lines),
    {
      fund_name: record.fund_name,
      amc_name: record.amc_name,
      category: record.category,
      fund_type: record.fund_type,
      risk_level: record.risk_level,
      nav: record.nav,
      aum: record.aum,
      expense_ratio: record.expense_ratio,
      benchmark: record.benchmark,
      fund_manager: record.fund_manager,
      launch_date: record.launch_date,
    },
  )
}

function buildFundObjective(record: CanonicalFundRecord): SectionDocument {
  const lines = [
    `# ${record.fund_name} — Investment Objective`,
    '',
    record.fund_objective
      ? `## Investment Objective\n\n${record.fund_objective}`
      : '## Investment Objective\n\nNot available.',
    '',
    record.investment_strategy
      ? `## Investment Strategy\n\n${record.investment_strategy}`
      : '',
  ]

  return makeSection(
    record,
    'fund_objective',
    `${record.fund_name} — Investment Objective`,
    buildMarkdown(lines),
    {
      fund_objective: record.fund_objective,
      investment_strategy: record.investment_strategy,
    },
  )
}

function buildFundDetails(record: CanonicalFundRecord): SectionDocument {
  const lines = [
    `# ${record.fund_name} — Fund Details`,
    '',
    '| Parameter | Value |',
    '|-----------|-------|',
    `| AMC | ${record.amc_name} |`,
    `| Category | ${record.category ?? 'N/A'} |`,
    `| Fund Type | ${record.fund_type ?? 'N/A'} |`,
    `| Risk Level | ${record.risk_level ?? 'N/A'} |`,
    `| Expense Ratio | ${pct(record.expense_ratio)} |`,
    `| Exit Load | ${record.exit_load ?? 'N/A'} |`,
    `| Minimum SIP | ${rupees(record.minimum_sip)} |`,
    `| Minimum Investment | ${rupees(record.minimum_investment)} |`,
    `| Benchmark | ${record.benchmark ?? 'N/A'} |`,
    `| Fund Manager | ${record.fund_manager ?? 'N/A'} |`,
    `| Launch Date | ${record.launch_date ?? 'N/A'} |`,
    `| AUM | ${record.aum !== null ? `₹${record.aum} Cr` : 'N/A'} |`,
  ]

  return makeSection(
    record,
    'fund_details',
    `${record.fund_name} — Fund Details`,
    buildMarkdown(lines),
    {
      expense_ratio: record.expense_ratio,
      exit_load: record.exit_load,
      minimum_sip: record.minimum_sip,
      minimum_investment: record.minimum_investment,
      launch_date: record.launch_date,
      aum: record.aum,
    },
  )
}

function buildReturns(record: CanonicalFundRecord): SectionDocument {
  const lines = [
    `# ${record.fund_name} — Returns`,
    '',
    '| Period | Returns |',
    '|--------|---------|',
    `| 1 Year | ${pct(record.return_1y)} |`,
    `| 3 Year | ${pct(record.return_3y)} |`,
    `| 5 Year | ${pct(record.return_5y)} |`,
  ]

  return makeSection(
    record,
    'returns',
    `${record.fund_name} — Returns`,
    buildMarkdown(lines),
    {
      return_1y: record.return_1y,
      return_3y: record.return_3y,
      return_5y: record.return_5y,
    },
  )
}

function buildHoldings(record: CanonicalFundRecord): SectionDocument {
  const holdingLines = [
    `# ${record.fund_name} — Top Holdings`,
    '',
  ]

  if (record.top_holdings.length > 0) {
    holdingLines.push('| Stock / Security | Weight | Sector |')
    holdingLines.push('|-----------------|--------|--------|')
    for (const h of record.top_holdings) {
      holdingLines.push(`| ${h.name} | ${pct(h.percentage)} | ${h.sector ?? 'N/A'} |`)
    }
  } else {
    holdingLines.push('Holdings data not available.')
  }

  return makeSection(
    record,
    'holdings',
    `${record.fund_name} — Top Holdings`,
    buildMarkdown(holdingLines),
    { top_holdings: record.top_holdings },
  )
}

function buildAssetAllocation(record: CanonicalFundRecord): SectionDocument {
  const { equity, debt, cash, other } = record.asset_allocation
  const lines = [
    `# ${record.fund_name} — Asset Allocation`,
    '',
    '| Asset Class | Allocation |',
    '|-------------|------------|',
    `| Equity | ${pct(equity)} |`,
    `| Debt | ${pct(debt)} |`,
    `| Cash | ${pct(cash)} |`,
    `| Other | ${pct(other)} |`,
  ]

  if (record.sector_allocation.length > 0) {
    lines.push('', '## Sector Allocation', '', '| Sector | Weight |', '|--------|--------|')
    for (const s of record.sector_allocation) {
      lines.push(`| ${s.sector} | ${pct(s.percentage)} |`)
    }
  }

  return makeSection(
    record,
    'asset_allocation',
    `${record.fund_name} — Asset Allocation`,
    buildMarkdown(lines),
    {
      asset_allocation: record.asset_allocation,
      sector_allocation: record.sector_allocation,
    },
  )
}

function buildRiskInformation(record: CanonicalFundRecord): SectionDocument {
  const lines = [
    `# ${record.fund_name} — Risk Information`,
    '',
    `**Risk Level:** ${record.risk_level ?? 'N/A'}`,
    '',
    `This fund is categorized as **${record.risk_level ?? 'unrated'}** risk.`,
    `It invests in ${record.category ?? 'diversified'} instruments.`,
    '',
    record.expense_ratio !== null
      ? `The expense ratio is **${record.expense_ratio}%**, which affects net returns.`
      : '',
    record.exit_load ? `**Exit Load:** ${record.exit_load}` : '',
  ]

  return makeSection(
    record,
    'risk_information',
    `${record.fund_name} — Risk Information`,
    buildMarkdown(lines),
    {
      risk_level: record.risk_level,
      expense_ratio: record.expense_ratio,
      exit_load: record.exit_load,
      category: record.category,
    },
  )
}

function buildTaxInformation(record: CanonicalFundRecord): SectionDocument {
  const lines = [
    `# ${record.fund_name} — Tax Information`,
    '',
    record.tax_information
      ? record.tax_information
      : 'Tax information not available. Consult a financial advisor for tax implications.',
  ]

  return makeSection(
    record,
    'tax_information',
    `${record.fund_name} — Tax Information`,
    buildMarkdown(lines),
    { tax_information: record.tax_information },
  )
}

function buildFaq(record: CanonicalFundRecord): SectionDocument {
  const lines = [`# ${record.fund_name} — FAQ`, '']

  if (record.faq_content.length > 0) {
    for (const item of record.faq_content) {
      lines.push(`## ${item.question}`, '', item.answer, '')
    }
  } else {
    lines.push('No FAQ content available.')
  }

  return makeSection(
    record,
    'faq',
    `${record.fund_name} — FAQ`,
    buildMarkdown(lines),
    { faq_count: record.faq_content.length, faq: record.faq_content },
  )
}

export function buildSectionDocuments(record: CanonicalFundRecord): SectionDocument[] {
  return [
    buildFundOverview(record),
    buildFundObjective(record),
    buildFundDetails(record),
    buildReturns(record),
    buildHoldings(record),
    buildAssetAllocation(record),
    buildRiskInformation(record),
    buildTaxInformation(record),
    buildFaq(record),
  ]
}
