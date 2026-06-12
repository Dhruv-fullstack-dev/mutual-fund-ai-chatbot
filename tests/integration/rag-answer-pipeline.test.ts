/**
 * Integration: RagPipeline → AnswerPipeline
 *
 * Uses real implementations of both pipelines. Only the external leaf services
 * (SearchService.search and GeminiService.generate) are mocked.
 * Validates the data contract between retrieval and generation.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { RagPipeline } from '@/lib/rag/rag-pipeline'
import { AnswerPipeline } from '@/lib/generation/answer-pipeline'
import type { GeminiService } from '@/lib/generation/gemini-service'
import { makeSearchResult, makeSearchService } from '../mocks/search-service'
import { DEFAULT_GEMINI_RESPONSE, INSUFFICIENT_SIGNAL_RESPONSE } from '../mocks/gemini'

function makeGeminiMock(text?: string): GeminiService {
  return {
    generate: vi.fn().mockResolvedValue(text
      ? { text, usage: { prompt_tokens: 100, completion_tokens: 50, total_tokens: 150 } }
      : DEFAULT_GEMINI_RESPONSE),
    getModelName: vi.fn().mockReturnValue('gemini-2.5-flash'),
  } as unknown as GeminiService
}

beforeEach(() => vi.clearAllMocks())

// ---------------------------------------------------------------------------
// Mutual fund query: full retrieval → generation flow
// ---------------------------------------------------------------------------

describe('RAG + Answer integration — mutual fund query', () => {
  it('produces an answer when retrieval succeeds and Gemini responds', async () => {
    const gemini = makeGeminiMock()
    const search = makeSearchService([makeSearchResult()])
    const rag = new RagPipeline(search as never, { confidence_threshold: 0.1 })
    const answer = new AnswerPipeline(gemini)

    const ctx = await rag.run('What is the expense ratio of SBI Bluechip Fund?')
    const result = await answer.run(ctx)

    expect(result.answer).toBeTruthy()
    expect(result.insufficient_context).toBe(false)
    expect(result.is_refusal).toBe(false)
  })

  it('calls Gemini exactly once for a mutual fund query with results', async () => {
    const gemini = makeGeminiMock()
    const search = makeSearchService([makeSearchResult()])
    const rag = new RagPipeline(search as never, { confidence_threshold: 0.1 })
    const answer = new AnswerPipeline(gemini)

    const ctx = await rag.run('SBI Bluechip Fund 3 year returns')
    await answer.run(ctx)

    expect((gemini as unknown as { generate: ReturnType<typeof vi.fn> }).generate).toHaveBeenCalledTimes(1)
  })

  it('citations from context flow through to the answer result', async () => {
    const gemini = makeGeminiMock()
    const search = makeSearchService([makeSearchResult()])
    const rag = new RagPipeline(search as never, { confidence_threshold: 0.1 })
    const answer = new AnswerPipeline(gemini)

    const ctx = await rag.run('SBI Bluechip Fund holdings and returns')
    const result = await answer.run(ctx)

    expect(result.citations.length).toBeGreaterThan(0)
    expect(result.citations[0]).toHaveProperty('source_url')
    expect(result.citations[0]).toHaveProperty('fund_name')
  })

  it('token_usage is populated after Gemini call', async () => {
    const gemini = makeGeminiMock()
    const search = makeSearchService([makeSearchResult()])
    const rag = new RagPipeline(search as never, { confidence_threshold: 0.1 })
    const answer = new AnswerPipeline(gemini)

    const ctx = await rag.run('SBI Bluechip Fund expense ratio')
    const result = await answer.run(ctx)

    expect(result.token_usage).not.toBeNull()
    expect(result.token_usage!.total_tokens).toBeGreaterThan(0)
  })

  it('model name is included in result', async () => {
    const gemini = makeGeminiMock()
    const search = makeSearchService([makeSearchResult()])
    const rag = new RagPipeline(search as never, { confidence_threshold: 0.1 })
    const answer = new AnswerPipeline(gemini)

    const ctx = await rag.run('SBI Bluechip Fund NAV')
    const result = await answer.run(ctx)

    expect(result.model).toBe('gemini-2.5-flash')
  })

  it('confidence_score from context is in [0, 1]', async () => {
    const gemini = makeGeminiMock()
    const search = makeSearchService([makeSearchResult()])
    const rag = new RagPipeline(search as never, { confidence_threshold: 0.1 })
    const answer = new AnswerPipeline(gemini)

    const ctx = await rag.run('HDFC Flexi Cap Fund returns')
    const result = await answer.run(ctx)

    expect(result.confidence_score).toBeGreaterThanOrEqual(0)
    expect(result.confidence_score).toBeLessThanOrEqual(1)
  })

  it('detailed mode is propagated to answer result', async () => {
    const gemini = makeGeminiMock()
    const search = makeSearchService([makeSearchResult()])
    const rag = new RagPipeline(search as never, { confidence_threshold: 0.1 })
    const answer = new AnswerPipeline(gemini)

    const ctx = await rag.run('SBI Bluechip Fund comprehensive analysis')
    const result = await answer.run(ctx, 'detailed')

    expect(result.answer_mode).toBe('detailed')
  })
})

// ---------------------------------------------------------------------------
// OOD query: short-circuit before retrieval and Gemini
// ---------------------------------------------------------------------------

describe('RAG + Answer integration — out-of-domain query', () => {
  it('OOD result has is_refusal=true and no Gemini call', async () => {
    const gemini = makeGeminiMock()
    const search = makeSearchService()
    const rag = new RagPipeline(search as never)
    const answer = new AnswerPipeline(gemini)

    const ctx = await rag.run('Who won the cricket world cup?')
    const result = await answer.run(ctx)

    expect(result.is_refusal).toBe(true)
    expect((gemini as unknown as { generate: ReturnType<typeof vi.fn> }).generate).not.toHaveBeenCalled()
  })

  it('OOD result has no citations', async () => {
    const gemini = makeGeminiMock()
    const search = makeSearchService()
    const rag = new RagPipeline(search as never)
    const answer = new AnswerPipeline(gemini)

    const ctx = await rag.run('Tell me about Python programming')
    const result = await answer.run(ctx)

    expect(result.citations).toHaveLength(0)
  })

  it('search is not called for OOD query', async () => {
    const search = makeSearchService()
    const gemini = makeGeminiMock()
    const rag = new RagPipeline(search as never)
    const answer = new AnswerPipeline(gemini)

    const ctx = await rag.run('What is the weather in Mumbai?')
    await answer.run(ctx)

    expect((search as unknown as { search: ReturnType<typeof vi.fn> }).search).not.toHaveBeenCalled()
  })
})

// ---------------------------------------------------------------------------
// Greeting: short-circuit before retrieval and Gemini
// ---------------------------------------------------------------------------

describe('RAG + Answer integration — greeting', () => {
  it('greeting returns fixed response without Gemini call', async () => {
    const gemini = makeGeminiMock()
    const search = makeSearchService()
    const rag = new RagPipeline(search as never)
    const answer = new AnswerPipeline(gemini)

    const ctx = await rag.run('Hello!')
    const result = await answer.run(ctx)

    expect(result.query_type).toBe('greeting')
    expect(result.is_refusal).toBe(false)
    expect((gemini as unknown as { generate: ReturnType<typeof vi.fn> }).generate).not.toHaveBeenCalled()
  })

  it('greeting answer mentions mutual funds assistance', async () => {
    const gemini = makeGeminiMock()
    const search = makeSearchService()
    const rag = new RagPipeline(search as never)
    const answer = new AnswerPipeline(gemini)

    const ctx = await rag.run('hi')
    const result = await answer.run(ctx)

    expect(result.answer.toLowerCase()).toMatch(/mutual fund|fund/i)
  })
})

// ---------------------------------------------------------------------------
// Insufficient context: no results → no Gemini call
// ---------------------------------------------------------------------------

describe('RAG + Answer integration — insufficient context', () => {
  it('no search results → insufficient_context=true, no Gemini call', async () => {
    const gemini = makeGeminiMock()
    const search = makeSearchService([])
    const rag = new RagPipeline(search as never)
    const answer = new AnswerPipeline(gemini)

    const ctx = await rag.run('SBI Bluechip Fund expense ratio')
    const result = await answer.run(ctx)

    expect(result.insufficient_context).toBe(true)
    expect((gemini as unknown as { generate: ReturnType<typeof vi.fn> }).generate).not.toHaveBeenCalled()
  })

  it('insufficient context result has no citations', async () => {
    const gemini = makeGeminiMock()
    const search = makeSearchService([])
    const rag = new RagPipeline(search as never)
    const answer = new AnswerPipeline(gemini)

    const ctx = await rag.run('HDFC Small Cap Fund holdings')
    const result = await answer.run(ctx)

    expect(result.citations).toHaveLength(0)
  })
})

// ---------------------------------------------------------------------------
// Gemini self-refuses: parseResponse detects insufficient signal
// ---------------------------------------------------------------------------

describe('RAG + Answer integration — Gemini self-refuses', () => {
  it('Gemini insufficient signal → insufficient_context=true, is_refusal=false', async () => {
    const gemini = makeGeminiMock(INSUFFICIENT_SIGNAL_RESPONSE.text)
    const search = makeSearchService([makeSearchResult()])
    const rag = new RagPipeline(search as never, { confidence_threshold: 0.1 })
    const answer = new AnswerPipeline(gemini)

    const ctx = await rag.run('SBI Bluechip Fund portfolio details')
    const result = await answer.run(ctx)

    expect(result.insufficient_context).toBe(true)
    expect(result.is_refusal).toBe(false)
  })

  it('Gemini self-refuse clears citations', async () => {
    const gemini = makeGeminiMock(INSUFFICIENT_SIGNAL_RESPONSE.text)
    const search = makeSearchService([makeSearchResult()])
    const rag = new RagPipeline(search as never, { confidence_threshold: 0.1 })
    const answer = new AnswerPipeline(gemini)

    const ctx = await rag.run('SBI Bluechip Fund detailed analysis')
    const result = await answer.run(ctx)

    expect(result.citations).toHaveLength(0)
  })
})
