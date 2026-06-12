import { describe, it, expect, beforeEach } from 'vitest'
import {
  estimateCost,
  formatCostUsd,
  costTracker,
  GEMINI_PRICING,
} from '@/lib/cost/tracker'
import type { TokenUsage } from '@/lib/types/generation'

function makeUsage(overrides: Partial<TokenUsage> = {}): TokenUsage {
  return {
    prompt_tokens: 1000,
    completion_tokens: 500,
    total_tokens: 1500,
    ...overrides,
  }
}

beforeEach(() => {
  costTracker.reset()
})

// ---------------------------------------------------------------------------
// estimateCost
// ---------------------------------------------------------------------------

describe('estimateCost', () => {
  it('calculates prompt cost correctly', () => {
    const usage = makeUsage({ prompt_tokens: 1_000_000, completion_tokens: 0, total_tokens: 1_000_000 })
    const cost = estimateCost(usage)
    expect(cost.promptCostUsd).toBeCloseTo(GEMINI_PRICING.promptCostPerMillion, 6)
  })

  it('calculates completion cost correctly', () => {
    const usage = makeUsage({ prompt_tokens: 0, completion_tokens: 1_000_000, total_tokens: 1_000_000 })
    const cost = estimateCost(usage)
    expect(cost.completionCostUsd).toBeCloseTo(GEMINI_PRICING.completionCostPerMillion, 6)
  })

  it('totalCostUsd is the sum of prompt and completion costs', () => {
    const usage = makeUsage({ prompt_tokens: 100, completion_tokens: 50, total_tokens: 150 })
    const cost = estimateCost(usage)
    expect(cost.totalCostUsd).toBeCloseTo(cost.promptCostUsd + cost.completionCostUsd, 10)
  })

  it('returns zero cost for zero tokens', () => {
    const cost = estimateCost(makeUsage({ prompt_tokens: 0, completion_tokens: 0, total_tokens: 0 }))
    expect(cost.promptCostUsd).toBe(0)
    expect(cost.completionCostUsd).toBe(0)
    expect(cost.totalCostUsd).toBe(0)
  })

  it('accepts custom pricing', () => {
    const customPricing = { promptCostPerMillion: 1.0, completionCostPerMillion: 2.0 }
    const usage = makeUsage({ prompt_tokens: 1_000_000, completion_tokens: 1_000_000, total_tokens: 2_000_000 })
    const cost = estimateCost(usage, customPricing)
    expect(cost.promptCostUsd).toBeCloseTo(1.0, 6)
    expect(cost.completionCostUsd).toBeCloseTo(2.0, 6)
  })

  it('completion costs more per token than prompt (Gemini default)', () => {
    const usage = makeUsage({ prompt_tokens: 1000, completion_tokens: 1000, total_tokens: 2000 })
    const cost = estimateCost(usage)
    expect(cost.completionCostUsd).toBeGreaterThan(cost.promptCostUsd)
  })
})

// ---------------------------------------------------------------------------
// formatCostUsd
// ---------------------------------------------------------------------------

describe('formatCostUsd', () => {
  it('formats with $ prefix', () => {
    expect(formatCostUsd(0.001234)).toMatch(/^\$/)
  })

  it('formats to 6 decimal places', () => {
    const formatted = formatCostUsd(0.000123456)
    expect(formatted).toBe('$0.000123')
  })

  it('formats zero correctly', () => {
    expect(formatCostUsd(0)).toBe('$0.000000')
  })
})

// ---------------------------------------------------------------------------
// CostTracker
// ---------------------------------------------------------------------------

describe('CostTracker', () => {
  it('starts with zero totals', () => {
    const totals = costTracker.getTotals()
    expect(totals.promptTokens).toBe(0)
    expect(totals.completionTokens).toBe(0)
    expect(totals.requestCount).toBe(0)
  })

  it('accumulates token usage across multiple track() calls', () => {
    costTracker.track(makeUsage({ prompt_tokens: 100, completion_tokens: 50, total_tokens: 150 }))
    costTracker.track(makeUsage({ prompt_tokens: 200, completion_tokens: 100, total_tokens: 300 }))
    const totals = costTracker.getTotals()
    expect(totals.promptTokens).toBe(300)
    expect(totals.completionTokens).toBe(150)
    expect(totals.requestCount).toBe(2)
  })

  it('totalTokens equals promptTokens + completionTokens', () => {
    costTracker.track(makeUsage({ prompt_tokens: 400, completion_tokens: 200, total_tokens: 600 }))
    const totals = costTracker.getTotals()
    expect(totals.totalTokens).toBe(totals.promptTokens + totals.completionTokens)
  })

  it('estimated cost uses GEMINI_PRICING by default', () => {
    costTracker.track(makeUsage({ prompt_tokens: 1_000_000, completion_tokens: 0, total_tokens: 1_000_000 }))
    const { estimatedCost } = costTracker.getTotals()
    expect(estimatedCost.promptCostUsd).toBeCloseTo(GEMINI_PRICING.promptCostPerMillion, 6)
  })

  it('reset() clears all tracked data', () => {
    costTracker.track(makeUsage())
    costTracker.reset()
    const totals = costTracker.getTotals()
    expect(totals.promptTokens).toBe(0)
    expect(totals.completionTokens).toBe(0)
    expect(totals.requestCount).toBe(0)
  })
})
