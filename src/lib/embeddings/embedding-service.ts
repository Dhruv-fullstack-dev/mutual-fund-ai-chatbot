import { GoogleGenerativeAI } from '@google/generative-ai'
import { logger } from '../logger'
import {
  EMBEDDING_MODEL,
  EMBEDDING_DIMENSIONS,
  COST_PER_1K_CHARS,
  type EmbeddingServiceStats,
} from '../types/embedding'

const DEFAULT_RETRIES = 3
const BASE_RETRY_DELAY_MS = 1000

function sleep(ms: number): Promise<void> {
  return new Promise(r => setTimeout(r, ms))
}

export class EmbeddingService {
  private readonly model: ReturnType<InstanceType<typeof GoogleGenerativeAI>['getGenerativeModel']>
  private readonly maxRetries: number
  private readonly retryDelayMs: number
  private stats: EmbeddingServiceStats = { total_chars: 0, total_requests: 0, estimated_cost_usd: 0 }

  constructor(
    apiKey: string,
    options: { model?: string; retries?: number; retryDelayMs?: number } = {},
  ) {
    const genAI = new GoogleGenerativeAI(apiKey)
    this.model = genAI.getGenerativeModel({ model: options.model ?? EMBEDDING_MODEL })
    this.maxRetries = options.retries ?? DEFAULT_RETRIES
    this.retryDelayMs = options.retryDelayMs ?? BASE_RETRY_DELAY_MS
  }

  async embed(text: string): Promise<number[]> {
    let lastError: Error | null = null

    for (let attempt = 0; attempt <= this.maxRetries; attempt++) {
      try {
        const result = await this.model.embedContent(text)
        const vector = result.embedding.values

        if (vector.length !== EMBEDDING_DIMENSIONS) {
          logger.warn('Unexpected embedding dimensions', {
            expected: EMBEDDING_DIMENSIONS,
            got: vector.length,
          })
        }

        this.stats.total_chars += text.length
        this.stats.total_requests += 1
        this.stats.estimated_cost_usd += (text.length / 1000) * COST_PER_1K_CHARS

        return vector
      } catch (err) {
        lastError = err instanceof Error ? err : new Error(String(err))
        const isRetryable = isRetryableError(lastError)

        if (!isRetryable || attempt === this.maxRetries) {
          logger.error('Embedding failed', {
            attempt: attempt + 1,
            error: lastError.message,
            retryable: isRetryable,
          })
          throw lastError
        }

        const delay = this.retryDelayMs * Math.pow(2, attempt)
        logger.warn('Embedding error — retrying', {
          attempt: attempt + 1,
          max: this.maxRetries,
          delay_ms: delay,
          error: lastError.message,
        })
        await sleep(delay)
      }
    }

    throw lastError ?? new Error('Embedding failed: unknown error')
  }

  async embedBatch(texts: string[]): Promise<number[][]> {
    const results: number[][] = []
    for (const text of texts) {
      const vector = await this.embed(text)
      results.push(vector)
    }
    return results
  }

  getStats(): EmbeddingServiceStats {
    return { ...this.stats }
  }

  resetStats(): void {
    this.stats = { total_chars: 0, total_requests: 0, estimated_cost_usd: 0 }
  }
}

function isRetryableError(err: Error): boolean {
  const msg = err.message.toLowerCase()
  return (
    msg.includes('429') ||
    msg.includes('503') ||
    msg.includes('rate limit') ||
    msg.includes('quota') ||
    msg.includes('timeout') ||
    msg.includes('unavailable')
  )
}
