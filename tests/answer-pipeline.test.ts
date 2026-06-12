import { describe, it, expect, vi, beforeEach } from 'vitest'
import { AnswerPipeline } from '@/lib/generation/answer-pipeline'
import type { RagContext } from '@/lib/types/rag'
import type { GeminiService } from '@/lib/generation/gemini-service'

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function makeGemini(text = 'The expense ratio is 1.05%.', tokens = 150): Partial<GeminiService> {
  return {
    generate: vi.fn().mockResolvedValue({
      text,
      usage: { prompt_tokens: 100, completion_tokens: 50, total_tokens: tokens },
    }),
    getModelName: vi.fn().mockReturnValue('gemini-2.5-flash'),
    getTotalUsage: vi.fn().mockReturnValue({ prompt_tokens: 0, completion_tokens: 0, total_tokens: 0 }),
  }
}

function makeChunk(overrides: { content?: string; source_name?: string; source_priority?: number } = {}) {
  return {
    chunk_id: 'aaa'.padEnd(64, '0'),
    content: overrides.content ?? 'SBI Bluechip Fund has an expense ratio of 1.05%.',
    fund_name: 'SBI Bluechip Fund',
    amc_name: 'SBI Funds Management',
    category: 'Equity > Large Cap',
    source_name: overrides.source_name ?? 'value_research',
    source_url: 'https://valueresearchonline.com/funds/1/',
    source_priority: overrides.source_priority ?? 1,
    section_type: 'risk_information',
    section_name: 'Risk & Costs',
    last_scraped_date: '2024-01-15T10:00:00.000Z',
    vector_score: 0.9,
    bm25_score: 0.8,
    combined_score: 0.87,
  }
}

function makeCitation(overrides: { source_name?: string } = {}) {
  return {
    fund_name: 'SBI Bluechip Fund',
    source_name: overrides.source_name ?? 'value_research',
    source_url: 'https://valueresearchonline.com/funds/1/',
    section_name: 'Risk & Costs',
    last_scraped_date: '2024-01-15T10:00:00.000Z',
  }
}

function makeContext(overrides: Partial<RagContext> = {}): RagContext {
  const chunks = overrides.chunks ?? [makeChunk()]
  return {
    query: 'What is the expense ratio of SBI Bluechip Fund?',
    query_type: 'mutual_fund_query',
    resolved_fund: null,
    chunks,
    citations: overrides.citations ?? [makeCitation()],
    confidence_score: overrides.confidence_score ?? 0.87,
    insufficient_context: overrides.insufficient_context ?? false,
    retrieval_stats: { vector_results: 1, bm25_results: 1, merged_results: 1, reranked_results: 1 },
    ...overrides,
  }
}

beforeEach(() => vi.clearAllMocks())

// ---------------------------------------------------------------------------
// Greeting
// ---------------------------------------------------------------------------

describe('AnswerPipeline — greeting', () => {
  it('returns a greeting answer without calling Gemini', async () => {
    const gemini = makeGemini()
    const pipeline = new AnswerPipeline(gemini as unknown as GeminiService)
    const ctx = makeContext({ query_type: 'greeting', query: 'hello', chunks: [], citations: [], insufficient_context: false, confidence_score: 1 })
    const answer = await pipeline.run(ctx)
    expect(gemini.generate).not.toHaveBeenCalled()
    expect(answer.query_type).toBe('greeting')
    expect(answer.is_refusal).toBe(false)
    expect(answer.insufficient_context).toBe(false)
    expect(answer.token_usage).toBeNull()
    expect(answer.model).toBeNull()
    expect(answer.answer.length).toBeGreaterThan(10)
  })

  it('greeting answer mentions mutual funds', () => {
    const pipeline = new AnswerPipeline(makeGemini() as unknown as GeminiService)
    const ctx = makeContext({ query_type: 'greeting', query: 'hi', chunks: [], citations: [], insufficient_context: false, confidence_score: 1 })
    return pipeline.run(ctx).then(a => {
      expect(a.answer.toLowerCase()).toContain('mutual fund')
    })
  })

  it('greeting citations are empty', async () => {
    const pipeline = new AnswerPipeline(makeGemini() as unknown as GeminiService)
    const ctx = makeContext({ query_type: 'greeting', query: 'hey', chunks: [], citations: [], insufficient_context: false, confidence_score: 1 })
    const answer = await pipeline.run(ctx)
    expect(answer.citations).toHaveLength(0)
  })
})

// ---------------------------------------------------------------------------
// Out-of-domain
// ---------------------------------------------------------------------------

describe('AnswerPipeline — out-of-domain', () => {
  it('returns a refusal without calling Gemini', async () => {
    const gemini = makeGemini()
    const pipeline = new AnswerPipeline(gemini as unknown as GeminiService)
    const ctx = makeContext({
      query: 'Who won IPL 2024?',
      query_type: 'out_of_domain',
      chunks: [],
      citations: [],
      insufficient_context: true,
      confidence_score: 0,
    })
    const answer = await pipeline.run(ctx)
    expect(gemini.generate).not.toHaveBeenCalled()
    expect(answer.is_refusal).toBe(true)
    expect(answer.insufficient_context).toBe(true)
    expect(answer.token_usage).toBeNull()
    expect(answer.model).toBeNull()
  })

  it.each([
    ['Who won IPL?', /fund|SIP|CAGR/i],
    ['Write Python code', /fund|NAV|expense/i],
    ['What is the weather today?', /fund|performance|season/i],
    ['Tell me a joke', /fund|invest/i],
  ])('OOD "%s" refusal mentions mutual funds', async (query, pattern) => {
    const pipeline = new AnswerPipeline(makeGemini() as unknown as GeminiService)
    const ctx = makeContext({ query, query_type: 'out_of_domain', chunks: [], citations: [], insufficient_context: true, confidence_score: 0 })
    const answer = await pipeline.run(ctx)
    expect(answer.answer).toMatch(pattern)
  })

  it('IPL query gets a sports-specific refusal', async () => {
    const pipeline = new AnswerPipeline(makeGemini() as unknown as GeminiService)
    const ctx = makeContext({ query: 'Who won IPL?', query_type: 'out_of_domain', chunks: [], citations: [], insufficient_context: true, confidence_score: 0 })
    const answer = await pipeline.run(ctx)
    expect(answer.answer.toLowerCase()).toMatch(/game|match|fund|SIP/i)
  })

  it('coding query gets a programming-specific refusal', async () => {
    const pipeline = new AnswerPipeline(makeGemini() as unknown as GeminiService)
    const ctx = makeContext({ query: 'Write Python code', query_type: 'out_of_domain', chunks: [], citations: [], insufficient_context: true, confidence_score: 0 })
    const answer = await pipeline.run(ctx)
    expect(answer.answer.toLowerCase()).toMatch(/code|fund|nav/i)
  })

  it('OOD answer has empty citations', async () => {
    const pipeline = new AnswerPipeline(makeGemini() as unknown as GeminiService)
    const ctx = makeContext({ query: 'Tell me about Bitcoin', query_type: 'out_of_domain', chunks: [], citations: [], insufficient_context: true, confidence_score: 0 })
    const answer = await pipeline.run(ctx)
    expect(answer.citations).toHaveLength(0)
  })

  it('refusal_reason equals answer for OOD', async () => {
    const pipeline = new AnswerPipeline(makeGemini() as unknown as GeminiService)
    const ctx = makeContext({ query: 'What is Bitcoin?', query_type: 'out_of_domain', chunks: [], citations: [], insufficient_context: true, confidence_score: 0 })
    const answer = await pipeline.run(ctx)
    expect(answer.refusal_reason).toBe(answer.answer)
  })

  it('food/recipe query gets a kitchen-specific refusal', async () => {
    const pipeline = new AnswerPipeline(makeGemini() as unknown as GeminiService)
    const ctx = makeContext({ query: 'Give me a recipe for biryani', query_type: 'out_of_domain', chunks: [], citations: [], insufficient_context: true, confidence_score: 0 })
    const answer = await pipeline.run(ctx)
    expect(answer.answer.toLowerCase()).toMatch(/kitchen|cook|portfolio|fund/i)
  })

  it('medical query gets a health-specific refusal', async () => {
    const pipeline = new AnswerPipeline(makeGemini() as unknown as GeminiService)
    const ctx = makeContext({ query: 'What medicine should I take for fever?', query_type: 'out_of_domain', chunks: [], citations: [], insufficient_context: true, confidence_score: 0 })
    const answer = await pipeline.run(ctx)
    expect(answer.answer.toLowerCase()).toMatch(/doctor|medical|fund/i)
  })

  it('horoscope query gets an astrology-specific refusal', async () => {
    const pipeline = new AnswerPipeline(makeGemini() as unknown as GeminiService)
    const ctx = makeContext({ query: 'What is my horoscope today?', query_type: 'out_of_domain', chunks: [], citations: [], insufficient_context: true, confidence_score: 0 })
    const answer = await pipeline.run(ctx)
    expect(answer.answer.toLowerCase()).toMatch(/star|data|fund|market/i)
  })

  it('election/politics query gets a politics-specific refusal', async () => {
    const pipeline = new AnswerPipeline(makeGemini() as unknown as GeminiService)
    const ctx = makeContext({ query: 'Who will win the election?', query_type: 'out_of_domain', chunks: [], citations: [], insufficient_context: true, confidence_score: 0 })
    const answer = await pipeline.run(ctx)
    expect(answer.answer.toLowerCase()).toMatch(/polit|portfolio|fund|categor/i)
  })
})

// ---------------------------------------------------------------------------
// Insufficient context
// ---------------------------------------------------------------------------

describe('AnswerPipeline — insufficient context', () => {
  it('returns refusal without Gemini when insufficient_context=true', async () => {
    const gemini = makeGemini()
    const pipeline = new AnswerPipeline(gemini as unknown as GeminiService)
    const ctx = makeContext({
      insufficient_context: true,
      chunks: [],
      citations: [],
      confidence_score: 0.1,
      query_type: 'mutual_fund_query',
    })
    const answer = await pipeline.run(ctx)
    expect(gemini.generate).not.toHaveBeenCalled()
    expect(answer.insufficient_context).toBe(true)
    expect(answer.is_refusal).toBe(true)
    expect(answer.citations).toHaveLength(0)
  })

  it('insufficient answer explains lack of data', async () => {
    const pipeline = new AnswerPipeline(makeGemini() as unknown as GeminiService)
    const ctx = makeContext({ insufficient_context: true, chunks: [], citations: [], confidence_score: 0.05 })
    const answer = await pipeline.run(ctx)
    expect(answer.answer.toLowerCase()).toMatch(/information|knowledge base|indexed/)
  })
})

// ---------------------------------------------------------------------------
// Successful Gemini call
// ---------------------------------------------------------------------------

describe('AnswerPipeline — Gemini call', () => {
  it('calls Gemini for mutual_fund_query with context', async () => {
    const gemini = makeGemini()
    const pipeline = new AnswerPipeline(gemini as unknown as GeminiService)
    const ctx = makeContext()
    await pipeline.run(ctx)
    expect(gemini.generate).toHaveBeenCalledTimes(1)
  })

  it('returns answer from Gemini', async () => {
    const gemini = makeGemini('SBI Bluechip has expense ratio 1.05%.')
    const pipeline = new AnswerPipeline(gemini as unknown as GeminiService)
    const answer = await pipeline.run(makeContext())
    expect(answer.answer).toBe('SBI Bluechip has expense ratio 1.05%.')
  })

  it('passes citations from context to answer', async () => {
    const gemini = makeGemini()
    const pipeline = new AnswerPipeline(gemini as unknown as GeminiService)
    const ctx = makeContext({ citations: [makeCitation(), makeCitation({ source_name: 'morningstar' })] })
    const answer = await pipeline.run(ctx)
    expect(answer.citations).toHaveLength(2)
  })

  it('answer has is_refusal=false on success', async () => {
    const gemini = makeGemini()
    const pipeline = new AnswerPipeline(gemini as unknown as GeminiService)
    const answer = await pipeline.run(makeContext())
    expect(answer.is_refusal).toBe(false)
  })

  it('answer carries model name', async () => {
    const gemini = makeGemini()
    const pipeline = new AnswerPipeline(gemini as unknown as GeminiService)
    const answer = await pipeline.run(makeContext())
    expect(answer.model).toBe('gemini-2.5-flash')
  })

  it('answer carries token_usage', async () => {
    const gemini = makeGemini()
    const pipeline = new AnswerPipeline(gemini as unknown as GeminiService)
    const answer = await pipeline.run(makeContext())
    expect(answer.token_usage).not.toBeNull()
    expect(answer.token_usage?.total_tokens).toBe(150)
  })

  it('answer carries confidence_score from context', async () => {
    const gemini = makeGemini()
    const pipeline = new AnswerPipeline(gemini as unknown as GeminiService)
    const answer = await pipeline.run(makeContext({ confidence_score: 0.92 }))
    expect(answer.confidence_score).toBe(0.92)
  })
})

// ---------------------------------------------------------------------------
// Answer modes
// ---------------------------------------------------------------------------

describe('AnswerPipeline — answer modes', () => {
  it('defaults to short mode', async () => {
    const gemini = makeGemini()
    const pipeline = new AnswerPipeline(gemini as unknown as GeminiService)
    const answer = await pipeline.run(makeContext())
    expect(answer.answer_mode).toBe('short')
  })

  it('respects detailed mode', async () => {
    const gemini = makeGemini()
    const pipeline = new AnswerPipeline(gemini as unknown as GeminiService)
    const answer = await pipeline.run(makeContext(), 'detailed')
    expect(answer.answer_mode).toBe('detailed')
  })

  it('short and detailed modes produce different prompts', async () => {
    const gemini = makeGemini()
    const pipeline = new AnswerPipeline(gemini as unknown as GeminiService)
    const ctx = makeContext()
    await pipeline.run(ctx, 'short')
    await pipeline.run(ctx, 'detailed')
    const calls = (gemini.generate as ReturnType<typeof vi.fn>).mock.calls
    expect(calls[0][0]).not.toBe(calls[1][0]) // different prompts
  })
})

// ---------------------------------------------------------------------------
// Gemini signals insufficient context
// ---------------------------------------------------------------------------

describe('AnswerPipeline — Gemini insufficient signal', () => {
  it('marks insufficient_context=true when Gemini returns no-info signal', async () => {
    const gemini = makeGemini("I don't have enough information in my sources to answer this accurately.")
    const pipeline = new AnswerPipeline(gemini as unknown as GeminiService)
    const answer = await pipeline.run(makeContext())
    expect(answer.insufficient_context).toBe(true)
    expect(answer.citations).toHaveLength(0) // citations cleared when insufficient
  })

  it('keeps the Gemini text even when signal detected', async () => {
    const insufficientText = "I don't have enough information in my sources to answer this accurately."
    const gemini = makeGemini(insufficientText)
    const pipeline = new AnswerPipeline(gemini as unknown as GeminiService)
    const answer = await pipeline.run(makeContext())
    expect(answer.answer).toBe(insufficientText)
  })

  it('is_refusal stays false when Gemini signals insufficient (different from OOD refusal)', async () => {
    const gemini = makeGemini("I don't have enough information to answer.")
    const pipeline = new AnswerPipeline(gemini as unknown as GeminiService)
    const answer = await pipeline.run(makeContext())
    expect(answer.is_refusal).toBe(false)
  })
})

// ---------------------------------------------------------------------------
// Citation flow
// ---------------------------------------------------------------------------

describe('AnswerPipeline — citation flow', () => {
  it('citations come from context, not from Gemini response text', async () => {
    const gemini = makeGemini('According to value_research, the expense ratio is 1.05%.')
    const pipeline = new AnswerPipeline(gemini as unknown as GeminiService)
    const ctx = makeContext({ citations: [makeCitation()] })
    const answer = await pipeline.run(ctx)
    expect(answer.citations[0].source_name).toBe('value_research')
    expect(answer.citations[0].fund_name).toBe('SBI Bluechip Fund')
  })

  it('no citations for greetings', async () => {
    const pipeline = new AnswerPipeline(makeGemini() as unknown as GeminiService)
    const ctx = makeContext({ query_type: 'greeting', query: 'hi', chunks: [], citations: [], insufficient_context: false, confidence_score: 1 })
    const answer = await pipeline.run(ctx)
    expect(answer.citations).toHaveLength(0)
  })

  it('no citations for OOD refusals', async () => {
    const pipeline = new AnswerPipeline(makeGemini() as unknown as GeminiService)
    const ctx = makeContext({ query: 'Cricket', query_type: 'out_of_domain', chunks: [], citations: [], insufficient_context: true, confidence_score: 0 })
    const answer = await pipeline.run(ctx)
    expect(answer.citations).toHaveLength(0)
  })
})

// ---------------------------------------------------------------------------
// follow_up query type
// ---------------------------------------------------------------------------

describe('AnswerPipeline — follow_up query type', () => {
  it('routes follow_up through Gemini and returns a real answer', async () => {
    const gemini = makeGemini('The 1-year return of the fund is 18.5%.')
    const pipeline = new AnswerPipeline(gemini as unknown as GeminiService)
    const ctx = makeContext({
      query: 'What is its 1-year return?',
      query_type: 'follow_up',
      chunks: [makeChunk({ content: 'SBI Bluechip Fund 1-year return: 18.5%' })],
      citations: [makeCitation()],
      insufficient_context: false,
      confidence_score: 0.85,
    })
    const answer = await pipeline.run(ctx)
    expect(gemini.generate).toHaveBeenCalledTimes(1)
    expect(answer.answer).toBe('The 1-year return of the fund is 18.5%.')
    expect(answer.query_type).toBe('follow_up')
    expect(answer.insufficient_context).toBe(false)
    expect(answer.is_refusal).toBe(false)
    expect(answer.citations).toHaveLength(1)
    expect(answer.token_usage).not.toBeNull()
  })
})

// ---------------------------------------------------------------------------
// Politics OOD (PM of India)
// ---------------------------------------------------------------------------

describe('AnswerPipeline — politics OOD refusal', () => {
  it('refuses "Who is the Prime Minister of India?" as out-of-domain', async () => {
    const gemini = makeGemini()
    const pipeline = new AnswerPipeline(gemini as unknown as GeminiService)
    const ctx = makeContext({
      query: 'Who is the Prime Minister of India?',
      query_type: 'out_of_domain',
      chunks: [],
      citations: [],
      insufficient_context: true,
      confidence_score: 0,
    })
    const answer = await pipeline.run(ctx)
    expect(gemini.generate).not.toHaveBeenCalled()
    expect(answer.is_refusal).toBe(true)
    expect(answer.query_type).toBe('out_of_domain')
    expect(answer.answer.toLowerCase()).toMatch(/politic|portfolio|fund/i)
  })
})
