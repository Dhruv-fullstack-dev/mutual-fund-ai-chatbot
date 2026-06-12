export type SourceName = 'value_research' | 'morningstar'

export interface TopHolding {
  name: string
  percentage: number | null
  sector: string | null
}

export interface SectorAllocation {
  sector: string
  percentage: number | null
}

export interface AssetAllocation {
  equity: number | null
  debt: number | null
  cash: number | null
  other: number | null
}

export interface FaqItem {
  question: string
  answer: string
}

export interface CanonicalFundRecord {
  fund_name: string
  amc_name: string
  category: string | null
  fund_type: string | null
  risk_level: string | null
  expense_ratio: number | null
  exit_load: string | null
  aum: number | null
  nav: number | null
  fund_manager: string | null
  launch_date: string | null
  minimum_sip: number | null
  minimum_investment: number | null
  fund_objective: string | null
  investment_strategy: string | null
  top_holdings: TopHolding[]
  sector_allocation: SectorAllocation[]
  asset_allocation: AssetAllocation
  return_1y: number | null
  return_3y: number | null
  return_5y: number | null
  benchmark: string | null
  tax_information: string | null
  fund_description: string | null
  faq_content: FaqItem[]
  source_name: SourceName
  source_url: string
  last_scraped_date: string
  schema_version: string
}

export const EMPTY_ASSET_ALLOCATION: AssetAllocation = {
  equity: null,
  debt: null,
  cash: null,
  other: null,
}

export type SectionType =
  | 'fund_overview'
  | 'fund_objective'
  | 'fund_details'
  | 'returns'
  | 'holdings'
  | 'asset_allocation'
  | 'risk_information'
  | 'tax_information'
  | 'faq'

export const SOURCE_PRIORITY: Record<SourceName, number> = {
  value_research: 1,
  morningstar: 2,
}

export interface SectionDocument {
  doc_id: string
  fund_name: string
  amc_name: string
  source_name: SourceName
  source_url: string
  source_priority: number
  section_type: SectionType
  section_heading: string
  scrape_date: string
  version: number
  status: 'active' | 'superseded'
  content_markdown: string
  structured_data: Record<string, unknown>
}
