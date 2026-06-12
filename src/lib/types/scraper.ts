import type { SourceName } from './canonical'

export interface RawHolding {
  name: string
  percentage_text: string
  sector: string | null
}

export interface RawSectorAllocation {
  sector: string
  percentage_text: string
}

export interface RawAssetAllocation {
  equity_text: string | null
  debt_text: string | null
  cash_text: string | null
  other_text: string | null
}

export interface RawFaqItem {
  question: string
  answer: string
}

export interface RawExtractedData {
  fund_name: string | null
  amc_name: string | null
  category: string | null
  fund_type: string | null
  risk_level: string | null
  expense_ratio_text: string | null
  exit_load_text: string | null
  aum_text: string | null
  nav_text: string | null
  fund_manager: string | null
  launch_date_text: string | null
  minimum_sip_text: string | null
  minimum_investment_text: string | null
  fund_objective: string | null
  investment_strategy: string | null
  top_holdings_raw: RawHolding[]
  sector_allocation_raw: RawSectorAllocation[]
  asset_allocation_raw: RawAssetAllocation
  return_1y_text: string | null
  return_3y_text: string | null
  return_5y_text: string | null
  benchmark: string | null
  tax_information: string | null
  fund_description: string | null
  faq_raw: RawFaqItem[]
}

export interface RawFundData {
  url: string
  source_name: SourceName
  scraped_at: string
  content_hash: string
  http_status: number
  extracted: RawExtractedData
}

export interface DiscoveredUrl {
  url: string
  fund_name_hint: string | null
}
