import type { TokenUsage } from '../types/generation'

export interface CostEstimate {
  promptCostUsd: number
  completionCostUsd: number
  totalCostUsd: number
}

export interface ModelPricing {
  promptCostPerMillion: number
  completionCostPerMillion: number
}

// Gemini 2.5 Flash pricing (USD per 1M tokens)
export const GEMINI_PRICING: ModelPricing = {
  promptCostPerMillion: 0.075,
  completionCostPerMillion: 0.30,
}

export function estimateCost(usage: TokenUsage, pricing: ModelPricing = GEMINI_PRICING): CostEstimate {
  const promptCostUsd = (usage.prompt_tokens / 1_000_000) * pricing.promptCostPerMillion
  const completionCostUsd =
    (usage.completion_tokens / 1_000_000) * pricing.completionCostPerMillion
  return {
    promptCostUsd,
    completionCostUsd,
    totalCostUsd: promptCostUsd + completionCostUsd,
  }
}

export function formatCostUsd(usd: number): string {
  return `$${usd.toFixed(6)}`
}

class CostTracker {
  private totalPromptTokens = 0
  private totalCompletionTokens = 0
  private requestCount = 0

  track(usage: TokenUsage): void {
    this.totalPromptTokens += usage.prompt_tokens
    this.totalCompletionTokens += usage.completion_tokens
    this.requestCount++
  }

  getTotals(): {
    promptTokens: number
    completionTokens: number
    totalTokens: number
    requestCount: number
    estimatedCost: CostEstimate
  } {
    const estimatedCost = estimateCost({
      prompt_tokens: this.totalPromptTokens,
      completion_tokens: this.totalCompletionTokens,
      total_tokens: this.totalPromptTokens + this.totalCompletionTokens,
    })
    return {
      promptTokens: this.totalPromptTokens,
      completionTokens: this.totalCompletionTokens,
      totalTokens: this.totalPromptTokens + this.totalCompletionTokens,
      requestCount: this.requestCount,
      estimatedCost,
    }
  }

  reset(): void {
    this.totalPromptTokens = 0
    this.totalCompletionTokens = 0
    this.requestCount = 0
  }
}

export const costTracker = new CostTracker()
