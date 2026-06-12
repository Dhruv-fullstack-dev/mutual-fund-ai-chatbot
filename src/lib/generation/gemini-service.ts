import { GoogleGenerativeAI } from '@google/generative-ai'
import type { GeminiOptions, TokenUsage } from '../types/generation'
import {
  DEFAULT_GEMINI_MODEL,
  DEFAULT_TEMPERATURE,
  DEFAULT_MAX_TOKENS,
  DEFAULT_RETRIES,
  BASE_RETRY_DELAY_MS,
  DEFAULT_TIMEOUT_MS,
} from '../types/generation'
import { logger } from '../logger'

export interface GeminiResponse {
  text: string
  usage: TokenUsage
}

function sleep(ms: number): Promise<void> {
  return new Promise(r => setTimeout(r, ms))
}

function isRetryableError(err: Error): boolean {
  const msg = err.message.toLowerCase()
  return (
    msg.includes('429') ||
    msg.includes('503') ||
    msg.includes('rate limit') ||
    msg.includes('quota') ||
    msg.includes('timeout') ||
    msg.includes('unavailable') ||
    msg.includes('overloaded') ||
    msg.includes('econnreset') ||
    msg.includes('enotfound') ||
    msg.includes('etimedout') ||
    msg.includes('network') ||
    msg.includes('socket')
  )
}

export class GeminiService {
  private readonly model: ReturnType<InstanceType<typeof GoogleGenerativeAI>['getGenerativeModel']>
  private readonly modelName: string
  private readonly maxRetries: number
  private readonly retryDelayMs: number
  private readonly timeoutMs: number
  private usage: TokenUsage = { prompt_tokens: 0, completion_tokens: 0, total_tokens: 0 }

  constructor(apiKey: string, options: GeminiOptions = {}) {
    this.modelName = options.model ?? DEFAULT_GEMINI_MODEL
    this.maxRetries = options.retries ?? DEFAULT_RETRIES
    this.retryDelayMs = options.retryDelayMs ?? BASE_RETRY_DELAY_MS
    this.timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS

    const genAI = new GoogleGenerativeAI(apiKey)
    this.model = genAI.getGenerativeModel({
      model: this.modelName,
      generationConfig: {
        temperature: options.temperature ?? DEFAULT_TEMPERATURE,
        maxOutputTokens: options.maxOutputTokens ?? DEFAULT_MAX_TOKENS,
      },
    })
  }

  async generate(prompt: string): Promise<GeminiResponse> {
    let lastError: Error | null = null

    for (let attempt = 0; attempt <= this.maxRetries; attempt++) {
      let timeoutId: ReturnType<typeof setTimeout> | undefined
      try {
        const result = await Promise.race([
          this.model.generateContent(prompt),
          new Promise<never>((_, reject) => {
            timeoutId = setTimeout(
              () => reject(new Error(`timeout: Gemini request exceeded ${this.timeoutMs}ms`)),
              this.timeoutMs,
            )
          }),
        ])
        clearTimeout(timeoutId)

        const response = result.response
        const text = response.text()
        const meta = response.usageMetadata
        const tokenUsage: TokenUsage = {
          prompt_tokens: meta?.promptTokenCount ?? 0,
          completion_tokens: meta?.candidatesTokenCount ?? 0,
          total_tokens: meta?.totalTokenCount ?? 0,
        }

        this.usage.prompt_tokens += tokenUsage.prompt_tokens
        this.usage.completion_tokens += tokenUsage.completion_tokens
        this.usage.total_tokens += tokenUsage.total_tokens

        logger.debug('GeminiService: generation complete', {
          prompt_tokens: tokenUsage.prompt_tokens,
          completion_tokens: tokenUsage.completion_tokens,
        })

        return { text, usage: tokenUsage }
      } catch (err) {
        clearTimeout(timeoutId)
        lastError = err instanceof Error ? err : new Error(String(err))
        const retryable = isRetryableError(lastError)

        if (!retryable || attempt === this.maxRetries) {
          logger.error('GeminiService: generation failed', {
            attempt: attempt + 1,
            error: lastError.message,
            retryable,
          })
          throw lastError
        }

        const delay = this.retryDelayMs * Math.pow(2, attempt)
        logger.warn('GeminiService: retrying after error', {
          attempt: attempt + 1,
          max: this.maxRetries,
          delay_ms: delay,
          error: lastError.message,
        })
        await sleep(delay)
      }
    }

    throw lastError ?? new Error('GeminiService: generation failed: unknown error')
  }

  getModelName(): string {
    return this.modelName
  }

  getTotalUsage(): TokenUsage {
    return { ...this.usage }
  }

  resetUsage(): void {
    this.usage = { prompt_tokens: 0, completion_tokens: 0, total_tokens: 0 }
  }
}
