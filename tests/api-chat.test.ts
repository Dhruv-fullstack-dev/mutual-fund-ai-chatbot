import { describe, it, expect, vi, beforeEach } from 'vitest'
import type { RagContext } from '@/lib/types/rag'
import type { GeneratedAnswer } from '@/lib/types/generation'

const mockRagRun = vi.hoisted(() => vi.fn())
const mockAnswerRun = vi.hoisted(() => vi.fn())
const mockRateLimiterCheck = vi.hoisted(() => vi.fn().mockReturnValue(true))

vi.mock('@/lib/api/services', () => ({
  getRagPipeline: () => ({ run: mockRagRun }),
  getAnswerPipeline: () => ({ run: mockAnswerRun }),
  chatRateLimiter: { check: mockRateLimiterCheck },
}))

import { POST } from '@/app/api/chat/route'

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function makeRagContext(overrides: Partial<RagContext> = {}): RagContext {
  return {
    query: 'What is the expense ratio?',
    query_type: 'mutual_fund_query',
    resolved_fund: null,
    chunks: [],
    citations: [],
    confidence_score: 0.85,
    insufficient_context: false,
    retrieval_stats: { vector_results: 3, bm25_results: 3, merged_results: 3, reranked_results: 3 },
    ...overrides,
  }
}

function makeAnswer(overrides: Partial<GeneratedAnswer> = {}): GeneratedAnswer {
  return {
    query: 'What is the expense ratio?',
    answer: 'The expense ratio is 1.05%.',
    answer_mode: 'short',
    citations: [],
    confidence_score: 0.85,
    token_usage: { prompt_tokens: 100, completion_tokens: 50, total_tokens: 150 },
    model: 'gemini-2.5-flash',
    query_type: 'mutual_fund_query',
    insufficient_context: false,
    is_refusal: false,
    refusal_reason: null,
    ...overrides,
  }
}

function chatRequest(body: unknown, headers: Record<string, string> = {}): Request {
  return new Request('http://localhost/api/chat', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-forwarded-for': '1.2.3.4', ...headers },
    body: JSON.stringify(body),
  })
}

beforeEach(() => {
  vi.clearAllMocks()
  mockRateLimiterCheck.mockReturnValue(true)
  mockRagRun.mockResolvedValue(makeRagContext())
  mockAnswerRun.mockResolvedValue(makeAnswer())
})

// ---------------------------------------------------------------------------
// Happy path
// ---------------------------------------------------------------------------

describe('POST /api/chat — happy path', () => {
  it('returns 200 with answer for a valid request', async () => {
    const res = await POST(chatRequest({ query: 'What is the expense ratio?' }))
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body.answer).toBe('The expense ratio is 1.05%.')
  })

  it('response contains all required fields', async () => {
    const res = await POST(chatRequest({ query: 'test' }))
    const body = await res.json()
    expect(body).toHaveProperty('answer')
    expect(body).toHaveProperty('citations')
    expect(body).toHaveProperty('confidence_score')
    expect(body).toHaveProperty('response_mode')
    expect(body).toHaveProperty('query_type')
    expect(body).toHaveProperty('insufficient_context')
    expect(body).toHaveProperty('is_refusal')
    expect(body).toHaveProperty('token_usage')
  })

  it('defaults response_mode to short', async () => {
    const res = await POST(chatRequest({ query: 'test' }))
    expect(mockAnswerRun).toHaveBeenCalledWith(expect.anything(), 'short')
    const body = await res.json()
    expect(body.response_mode).toBe('short')
  })

  it('passes detailed mode through to answer pipeline', async () => {
    mockAnswerRun.mockResolvedValue(makeAnswer({ answer_mode: 'detailed' }))
    const res = await POST(chatRequest({ query: 'test', response_mode: 'detailed' }))
    expect(mockAnswerRun).toHaveBeenCalledWith(expect.anything(), 'detailed')
    const body = await res.json()
    expect(body.response_mode).toBe('detailed')
  })

  it('passes query to RAG pipeline', async () => {
    await POST(chatRequest({ query: 'What is SBI NAV?' }))
    expect(mockRagRun).toHaveBeenCalledWith('What is SBI NAV?')
  })

  it('response includes token_usage from generated answer', async () => {
    const res = await POST(chatRequest({ query: 'test' }))
    const body = await res.json()
    expect(body.token_usage).toEqual({ prompt_tokens: 100, completion_tokens: 50, total_tokens: 150 })
  })

  it('response includes citations from generated answer', async () => {
    const citation = {
      fund_name: 'SBI Bluechip Fund',
      source_name: 'value_research',
      source_url: 'https://example.com',
      section_name: 'Risk & Costs',
      last_scraped_date: '2024-01-15T10:00:00.000Z',
    }
    mockAnswerRun.mockResolvedValue(makeAnswer({ citations: [citation] }))
    const res = await POST(chatRequest({ query: 'test' }))
    const body = await res.json()
    expect(body.citations).toHaveLength(1)
    expect(body.citations[0].fund_name).toBe('SBI Bluechip Fund')
  })

  it('response includes confidence_score from generated answer', async () => {
    mockAnswerRun.mockResolvedValue(makeAnswer({ confidence_score: 0.92 }))
    const res = await POST(chatRequest({ query: 'test' }))
    const body = await res.json()
    expect(body.confidence_score).toBe(0.92)
  })

  it('returns Content-Type application/json', async () => {
    const res = await POST(chatRequest({ query: 'test' }))
    expect(res.headers.get('content-type')).toContain('application/json')
  })

  it('passes through greeting query_type in response', async () => {
    mockAnswerRun.mockResolvedValue(makeAnswer({
      query_type: 'greeting',
      is_refusal: false,
      insufficient_context: false,
      token_usage: null,
    }))
    const res = await POST(chatRequest({ query: 'hello' }))
    const body = await res.json()
    expect(body.query_type).toBe('greeting')
    expect(body.is_refusal).toBe(false)
  })

  it('passes through OOD refusal in response', async () => {
    mockAnswerRun.mockResolvedValue(makeAnswer({
      query_type: 'out_of_domain',
      is_refusal: true,
      insufficient_context: true,
      answer: "I only track mutual funds, not cricket scores.",
      token_usage: null,
    }))
    const res = await POST(chatRequest({ query: 'Who won IPL?' }))
    const body = await res.json()
    expect(body.is_refusal).toBe(true)
    expect(body.query_type).toBe('out_of_domain')
    expect(body.insufficient_context).toBe(true)
  })
})

// ---------------------------------------------------------------------------
// Validation errors
// ---------------------------------------------------------------------------

describe('POST /api/chat — validation errors', () => {
  it('returns 422 for missing query field', async () => {
    const res = await POST(chatRequest({ response_mode: 'short' }))
    expect(res.status).toBe(422)
    const body = await res.json()
    expect(body.code).toBe('VALIDATION_ERROR')
  })

  it('returns 422 for empty query string', async () => {
    const res = await POST(chatRequest({ query: '' }))
    expect(res.status).toBe(422)
    const body = await res.json()
    expect(body.code).toBe('VALIDATION_ERROR')
    expect(Array.isArray(body.details)).toBe(true)
  })

  it('returns 422 for query exceeding 1000 characters', async () => {
    const res = await POST(chatRequest({ query: 'a'.repeat(1001) }))
    expect(res.status).toBe(422)
    const body = await res.json()
    expect(body.code).toBe('VALIDATION_ERROR')
  })

  it('returns 422 for invalid response_mode', async () => {
    const res = await POST(chatRequest({ query: 'test', response_mode: 'verbose' }))
    expect(res.status).toBe(422)
    const body = await res.json()
    expect(body.code).toBe('VALIDATION_ERROR')
  })

  it('returns 422 for whitespace-only query', async () => {
    const res = await POST(chatRequest({ query: '   ' }))
    expect(res.status).toBe(422)
    const body = await res.json()
    expect(body.code).toBe('VALIDATION_ERROR')
  })

  it('returns 400 for non-JSON body', async () => {
    const req = new Request('http://localhost/api/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain' },
      body: 'not json',
    })
    const res = await POST(req)
    expect(res.status).toBe(400)
    const body = await res.json()
    expect(body.code).toBe('BAD_REQUEST')
  })

  it('does not call RAG pipeline on validation failure', async () => {
    await POST(chatRequest({ query: '' }))
    expect(mockRagRun).not.toHaveBeenCalled()
  })
})

// ---------------------------------------------------------------------------
// Rate limiting
// ---------------------------------------------------------------------------

describe('POST /api/chat — rate limiting', () => {
  it('returns 429 when rate limit is exceeded', async () => {
    mockRateLimiterCheck.mockReturnValue(false)
    const res = await POST(chatRequest({ query: 'test' }))
    expect(res.status).toBe(429)
    const body = await res.json()
    expect(body.code).toBe('RATE_LIMIT_EXCEEDED')
  })

  it('does not call RAG pipeline when rate limited', async () => {
    mockRateLimiterCheck.mockReturnValue(false)
    await POST(chatRequest({ query: 'test' }))
    expect(mockRagRun).not.toHaveBeenCalled()
  })

  it('uses x-forwarded-for header as rate limit key', async () => {
    await POST(chatRequest({ query: 'test' }, { 'x-forwarded-for': '5.6.7.8' }))
    expect(mockRateLimiterCheck).toHaveBeenCalledWith('5.6.7.8')
  })

  it('uses x-real-ip header as fallback when x-forwarded-for is absent', async () => {
    const req = new Request('http://localhost/api/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-real-ip': '9.10.11.12' },
      body: JSON.stringify({ query: 'test' }),
    })
    await POST(req)
    expect(mockRateLimiterCheck).toHaveBeenCalledWith('9.10.11.12')
  })

  it('falls back to "unknown" when no IP headers are present', async () => {
    const req = new Request('http://localhost/api/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ query: 'test' }),
    })
    await POST(req)
    expect(mockRateLimiterCheck).toHaveBeenCalledWith('unknown')
  })

  it('includes Retry-After header on 429 response', async () => {
    mockRateLimiterCheck.mockReturnValue(false)
    const res = await POST(chatRequest({ query: 'test' }))
    expect(res.status).toBe(429)
    expect(res.headers.get('retry-after')).toBe('60')
  })
})

// ---------------------------------------------------------------------------
// Error handling
// ---------------------------------------------------------------------------

describe('POST /api/chat — error handling', () => {
  it('returns 503 when Qdrant is unreachable', async () => {
    mockRagRun.mockRejectedValue(new Error('ECONNREFUSED: connection refused to qdrant'))
    const res = await POST(chatRequest({ query: 'test' }))
    expect(res.status).toBe(503)
    const body = await res.json()
    expect(body.code).toBe('SERVICE_UNAVAILABLE')
  })

  it('returns 503 when Gemini quota is exceeded', async () => {
    mockAnswerRun.mockRejectedValue(new Error('429 quota exceeded'))
    const res = await POST(chatRequest({ query: 'test' }))
    expect(res.status).toBe(503)
    const body = await res.json()
    expect(body.code).toBe('SERVICE_UNAVAILABLE')
  })

  it('returns 503 on timeout', async () => {
    mockRagRun.mockRejectedValue(new Error('timeout: request exceeded 30000ms'))
    const res = await POST(chatRequest({ query: 'test' }))
    expect(res.status).toBe(503)
  })

  it('returns 500 for unexpected errors', async () => {
    mockRagRun.mockRejectedValue(new Error('Unexpected internal failure'))
    const res = await POST(chatRequest({ query: 'test' }))
    expect(res.status).toBe(500)
    const body = await res.json()
    expect(body.code).toBe('INTERNAL_SERVER_ERROR')
  })

  it('error response always includes code and error fields', async () => {
    mockRagRun.mockRejectedValue(new Error('boom'))
    const res = await POST(chatRequest({ query: 'test' }))
    const body = await res.json()
    expect(body).toHaveProperty('error')
    expect(body).toHaveProperty('code')
  })
})
