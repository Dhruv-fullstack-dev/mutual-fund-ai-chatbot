import type { Citation, QueryType } from './rag'

export type AnswerMode = 'short' | 'detailed'

export interface GeminiOptions {
  model?: string
  temperature?: number
  maxOutputTokens?: number
  retries?: number
  retryDelayMs?: number
  timeoutMs?: number
}

export interface TokenUsage {
  prompt_tokens: number
  completion_tokens: number
  total_tokens: number
}

export interface GeneratedAnswer {
  query: string
  answer: string
  answer_mode: AnswerMode
  citations: Citation[]
  confidence_score: number
  token_usage: TokenUsage | null
  model: string | null
  query_type: QueryType
  insufficient_context: boolean
  is_refusal: boolean
  refusal_reason: string | null
}

export const DEFAULT_GEMINI_MODEL = 'gemini-2.5-flash'
export const DEFAULT_TEMPERATURE = 0.1
export const DEFAULT_MAX_TOKENS = 2048
export const DEFAULT_RETRIES = 3
export const BASE_RETRY_DELAY_MS = 1000
export const DEFAULT_TIMEOUT_MS = 30000
