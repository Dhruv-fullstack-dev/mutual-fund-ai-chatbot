import { z } from 'zod'
import type { CanonicalFundRecord } from '../types/canonical'

const TopHoldingSchema = z.object({
  name: z.string().min(1),
  percentage: z.number().nullable(),
  sector: z.string().nullable(),
})

const SectorAllocationSchema = z.object({
  sector: z.string().min(1),
  percentage: z.number().nullable(),
})

const AssetAllocationSchema = z.object({
  equity: z.number().min(0).max(100).nullable(),
  debt: z.number().min(0).max(100).nullable(),
  cash: z.number().min(0).max(100).nullable(),
  other: z.number().min(0).max(100).nullable(),
})

const FaqItemSchema = z.object({
  question: z.string().min(1),
  answer: z.string().min(1),
})

export const CanonicalFundRecordSchema = z.object({
  fund_name: z.string().min(1),
  amc_name: z.string().min(1),
  category: z.string().nullable(),
  fund_type: z.string().nullable(),
  risk_level: z.string().nullable(),
  expense_ratio: z.number().min(0).max(10).nullable(),
  exit_load: z.string().nullable(),
  aum: z.number().min(0).nullable(),
  nav: z.number().min(0).nullable(),
  fund_manager: z.string().nullable(),
  launch_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable(),
  minimum_sip: z.number().min(0).nullable(),
  minimum_investment: z.number().min(0).nullable(),
  fund_objective: z.string().nullable(),
  investment_strategy: z.string().nullable(),
  top_holdings: z.array(TopHoldingSchema),
  sector_allocation: z.array(SectorAllocationSchema),
  asset_allocation: AssetAllocationSchema,
  return_1y: z.number().nullable(),
  return_3y: z.number().nullable(),
  return_5y: z.number().nullable(),
  benchmark: z.string().nullable(),
  tax_information: z.string().nullable(),
  fund_description: z.string().nullable(),
  faq_content: z.array(FaqItemSchema),
  source_name: z.enum(['value_research', 'morningstar']),
  source_url: z.string().url(),
  last_scraped_date: z.string().datetime(),
  schema_version: z.string().min(1),
})

export interface ValidationResult {
  valid: boolean
  errors: string[]
  warnings: string[]
}

export function validateCanonical(record: unknown): ValidationResult {
  const result = CanonicalFundRecordSchema.safeParse(record)

  if (!result.success) {
    const errors = result.error.issues.map(
      issue => `${issue.path.join('.')}: ${issue.message}`,
    )
    return { valid: false, errors, warnings: [] }
  }

  const warnings = qualityWarnings(result.data)
  return { valid: true, errors: [], warnings }
}

function qualityWarnings(record: CanonicalFundRecord): string[] {
  const warnings: string[] = []

  if (record.nav === null) warnings.push('nav is null — NAV could not be extracted')
  if (record.aum === null) warnings.push('aum is null — AUM could not be extracted')
  if (record.expense_ratio === null) warnings.push('expense_ratio is null')
  if (!record.fund_objective) warnings.push('fund_objective is null')
  if (record.top_holdings.length === 0) warnings.push('top_holdings is empty')
  if (record.return_1y === null && record.return_3y === null && record.return_5y === null)
    warnings.push('all return fields are null — returns could not be extracted')
  if (!record.category) warnings.push('category is null')

  return warnings
}
