import type { CanonicalFundRecord } from '../types/canonical'
import type { RawFundData } from '../types/scraper'
import {
  parsePercentage,
  parseAmount,
  normalizeDate,
  normalizeHoldings,
  normalizeSectorAllocation,
  normalizeAssetAllocation,
  normalizeFaq,
} from './normalize'

const SCHEMA_VERSION = '1.0'

export function mapValueResearchToCanonical(raw: RawFundData): CanonicalFundRecord {
  const { extracted, url, scraped_at } = raw

  return {
    fund_name: extracted.fund_name ?? 'Unknown Fund',
    amc_name: extracted.amc_name ?? 'Unknown AMC',
    category: extracted.category,
    fund_type: extracted.fund_type,
    risk_level: extracted.risk_level,
    expense_ratio: parsePercentage(extracted.expense_ratio_text),
    exit_load: extracted.exit_load_text,
    aum: parseAmount(extracted.aum_text),
    nav: parseAmount(extracted.nav_text),
    fund_manager: extracted.fund_manager,
    launch_date: normalizeDate(extracted.launch_date_text),
    minimum_sip: parseAmount(extracted.minimum_sip_text),
    minimum_investment: parseAmount(extracted.minimum_investment_text),
    fund_objective: extracted.fund_objective,
    investment_strategy: extracted.investment_strategy,
    top_holdings: normalizeHoldings(extracted.top_holdings_raw),
    sector_allocation: normalizeSectorAllocation(extracted.sector_allocation_raw),
    asset_allocation: normalizeAssetAllocation(extracted.asset_allocation_raw),
    return_1y: parsePercentage(extracted.return_1y_text),
    return_3y: parsePercentage(extracted.return_3y_text),
    return_5y: parsePercentage(extracted.return_5y_text),
    benchmark: extracted.benchmark,
    tax_information: extracted.tax_information,
    fund_description: extracted.fund_description,
    faq_content: normalizeFaq(extracted.faq_raw),
    source_name: 'value_research',
    source_url: url,
    last_scraped_date: scraped_at,
    schema_version: SCHEMA_VERSION,
  }
}
