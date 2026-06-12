import { vi } from 'vitest'
import type { GeminiService, GeminiResponse } from '@/lib/generation/gemini-service'

export const DEFAULT_GEMINI_RESPONSE: GeminiResponse = {
  text: 'SBI Bluechip Fund has an expense ratio of 0.80% and delivered 18.5% CAGR over 3 years.',
  usage: { prompt_tokens: 120, completion_tokens: 60, total_tokens: 180 },
}

export const INSUFFICIENT_SIGNAL_RESPONSE: GeminiResponse = {
  text: "I don't have enough information in the provided context to answer this accurately.",
  usage: { prompt_tokens: 100, completion_tokens: 30, total_tokens: 130 },
}

export function makeGeminiService(response: Partial<GeminiResponse> = {}): GeminiService {
  return {
    generate: vi.fn().mockResolvedValue({ ...DEFAULT_GEMINI_RESPONSE, ...response }),
    getModelName: vi.fn().mockReturnValue('gemini-2.5-flash'),
  } as unknown as GeminiService
}
