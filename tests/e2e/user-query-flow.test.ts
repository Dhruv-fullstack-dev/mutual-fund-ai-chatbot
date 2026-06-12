/**
 * E2E: Full user query flow
 *
 * Tests the complete path: HTTP Request → Validation → Rate Limiting →
 * Real RagPipeline (classifyQuery → HybridRetrieval → Rerank → ContextBuilder) →
 * Real AnswerPipeline (buildPrompt → Gemini → parseResponse) → HTTP Response.
 *
 * Only the external leaf services are mocked:
 *   - SearchService.search() (replaces Qdrant + Embedding network calls)
 *   - GeminiService.generate() (replaces Gemini API call)
 */
import { describe, it, expect, vi, beforeEach } from 'vitest'
import type { SearchResult } from '@/lib/types/embedding'

// ---------------------------------------------------------------------------
// Leaf-service mocks (hoisted so vi.mock factory can reference them)
// ---------------------------------------------------------------------------

const mockGeminiGenerate = vi.hoisted(() => vi.fn())
const mockSearchFn = vi.hoisted(() => vi.fn())
const mockRateLimitCheck = vi.hoisted(() => vi.fn().mockReturnValue(true))

vi.mock('@/lib/api/services', async () => {
  const { RagPipeline } = await import('@/lib/rag/rag-pipeline')
  const { AnswerPipeline } = await import('@/lib/generation/answer-pipeline')

  const geminiMock = {
    generate: mockGeminiGenerate,
    getModelName: () => 'gemini-2.5-flash',
  }
  const searchMock = { search: mockSearchFn }

  return {
    getRagPipeline: () => new RagPipeline(searchMock as never, { confidence_threshold: 0.1 }),
    getAnswerPipeline: () => new AnswerPipeline(geminiMock as never),
    chatRateLimiter: {
      check: mockRateLimitCheck,
      getRemainingRequests: () => 25,
      reset: () => {},
    },
  }
})

import { POST } from '@/app/api/chat/route'

// ---------------------------------------------------------------------------
// Fixtures
// ---------------------------------------------------------------------------

const VALID_SEARCH_RESULT: SearchResult = {
  chunk_id: 'sbi001'.padEnd(64, '0'),
  score: 0.90,
  payload: {
    fund_name: 'SBI Bluechip Fund',
    amc_name: 'SBI Funds Management',
    category: 'Equity > Large Cap',
    source_name: 'value_research',
    source_url: 'https://valueresearchonline.com/funds/1/sbi-bluechip',
    source_priority: 1,
    section_type: 'fund_overview',
    section_name: 'Fund Overview',
    section_heading: 'Fund Overview',
    scrape_date: '2024-01-15T10:00:00.000Z',
    last_scraped_date: '2024-01-15T10:00:00.000Z',
    char_count: 400,
    content:
      'SBI Bluechip Fund is a large cap equity fund that primarily invests in the top 100 companies by market capitalisation. Expense ratio: 0.80%. 3Y CAGR: 18.5%. Fund Manager: Rohit Shimpi.',
    structured_data: {},
  },
}

const GEMINI_ANSWER = {
  text: 'SBI Bluechip Fund has an expense ratio of 0.80% and delivered a 3-year CAGR of 18.5%.',
  usage: { prompt_tokens: 250, completion_tokens: 80, total_tokens: 330 },
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

let ipCounter = 1

function chatRequest(body: unknown, extraHeaders: Record<string, string> = {}): Request {
  return new Request('http://localhost/api/chat', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-forwarded-for': `10.0.0.${ipCounter++}`,
      ...extraHeaders,
    },
    body: JSON.stringify(body),
  })
}

beforeEach(() => {
  vi.clearAllMocks()
  mockRateLimitCheck.mockReturnValue(true)
  mockSearchFn.mockResolvedValue([VALID_SEARCH_RESULT])
  mockGeminiGenerate.mockResolvedValue(GEMINI_ANSWER)
})

// ---------------------------------------------------------------------------
// Scenario 1: Valid mutual fund query (golden path)
// ---------------------------------------------------------------------------

describe('E2E — valid mutual fund query', () => {
  it('returns HTTP 200', async () => {
    const res = await POST(chatRequest({ query: 'What is the expense ratio of SBI Bluechip Fund?' }))
    expect(res.status).toBe(200)
  })

  it('response body has answer field', async () => {
    const res = await POST(chatRequest({ query: 'SBI Bluechip Fund 3 year returns' }))
    const body = await res.json()
    expect(body).toHaveProperty('answer')
    expect(typeof body.answer).toBe('string')
    expect(body.answer.length).toBeGreaterThan(0)
  })

  it('response body has citations array', async () => {
    const res = await POST(chatRequest({ query: 'SBI Bluechip Fund holdings' }))
    const body = await res.json()
    expect(body).toHaveProperty('citations')
    expect(Array.isArray(body.citations)).toBe(true)
  })

  it('response body has confidence_score in [0, 1]', async () => {
    const res = await POST(chatRequest({ query: 'SBI Bluechip Fund expense ratio' }))
    const body = await res.json()
    expect(body.confidence_score).toBeGreaterThanOrEqual(0)
    expect(body.confidence_score).toBeLessThanOrEqual(1)
  })

  it('response body has all required fields', async () => {
    const res = await POST(chatRequest({ query: 'SBI Bluechip Fund NAV history' }))
    const body = await res.json()
    const required = ['answer', 'citations', 'confidence_score', 'response_mode', 'query_type', 'insufficient_context', 'is_refusal']
    for (const field of required) {
      expect(body).toHaveProperty(field)
    }
  })

  it('has Content-Type: application/json', async () => {
    const res = await POST(chatRequest({ query: 'SBI Bluechip Fund details' }))
    expect(res.headers.get('content-type')).toContain('application/json')
  })

  it('Gemini is called exactly once for a valid query with results', async () => {
    await POST(chatRequest({ query: 'HDFC Flexi Cap Fund expense ratio' }))
    expect(mockGeminiGenerate).toHaveBeenCalledTimes(1)
  })

  it('SearchService is called for a valid mutual fund query', async () => {
    await POST(chatRequest({ query: 'Axis Bluechip Fund returns analysis' }))
    expect(mockSearchFn).toHaveBeenCalledTimes(1)
  })
})

// ---------------------------------------------------------------------------
// Scenario 2: Out-of-domain query
// ---------------------------------------------------------------------------

describe('E2E — out-of-domain query', () => {
  it('returns 200 (not 4xx) for OOD query', async () => {
    const res = await POST(chatRequest({ query: 'Who won the IPL 2024?' }))
    expect(res.status).toBe(200)
  })

  it('OOD response has is_refusal=true', async () => {
    const res = await POST(chatRequest({ query: 'Tell me about Bitcoin and crypto' }))
    const body = await res.json()
    expect(body.is_refusal).toBe(true)
  })

  it('OOD skips SearchService (no retrieval for off-topic queries)', async () => {
    await POST(chatRequest({ query: 'What is the weather in Delhi today?' }))
    expect(mockSearchFn).not.toHaveBeenCalled()
  })

  it('OOD skips Gemini call', async () => {
    await POST(chatRequest({ query: "Who's the prime minister of India?" }))
    expect(mockGeminiGenerate).not.toHaveBeenCalled()
  })
})

// ---------------------------------------------------------------------------
// Scenario 3: Greeting
// ---------------------------------------------------------------------------

describe('E2E — greeting', () => {
  it('greeting returns 200', async () => {
    const res = await POST(chatRequest({ query: 'Hello!' }))
    expect(res.status).toBe(200)
  })

  it('greeting response has query_type=greeting', async () => {
    const res = await POST(chatRequest({ query: 'Hi there' }))
    const body = await res.json()
    expect(body.query_type).toBe('greeting')
  })

  it('greeting skips Gemini', async () => {
    await POST(chatRequest({ query: 'Good morning' }))
    expect(mockGeminiGenerate).not.toHaveBeenCalled()
  })
})

// ---------------------------------------------------------------------------
// Scenario 4: Low confidence / insufficient context
// ---------------------------------------------------------------------------

describe('E2E — insufficient context', () => {
  it('empty search results → insufficient_context=true in response', async () => {
    mockSearchFn.mockResolvedValue([])
    const res = await POST(chatRequest({ query: 'Kotak Flexicap Fund detailed analysis' }))
    const body = await res.json()
    expect(body.insufficient_context).toBe(true)
  })

  it('empty search results → Gemini not called', async () => {
    mockSearchFn.mockResolvedValue([])
    await POST(chatRequest({ query: 'Nippon India Small Cap Fund holdings' }))
    expect(mockGeminiGenerate).not.toHaveBeenCalled()
  })

  it('insufficient context response still returns 200', async () => {
    mockSearchFn.mockResolvedValue([])
    const res = await POST(chatRequest({ query: 'Franklin India Prima Fund analysis' }))
    expect(res.status).toBe(200)
  })
})

// ---------------------------------------------------------------------------
// Scenario 5: Citation structure
// ---------------------------------------------------------------------------

describe('E2E — citation structure', () => {
  it('citations include source_url', async () => {
    const res = await POST(chatRequest({ query: 'SBI Bluechip Fund expense ratio and NAV' }))
    const body = await res.json()
    if (body.citations.length > 0) {
      expect(body.citations[0]).toHaveProperty('source_url')
      expect(typeof body.citations[0].source_url).toBe('string')
    }
  })

  it('citations include fund_name', async () => {
    const res = await POST(chatRequest({ query: 'SBI Bluechip Fund category and benchmark' }))
    const body = await res.json()
    if (body.citations.length > 0) {
      expect(body.citations[0]).toHaveProperty('fund_name')
    }
  })
})

// ---------------------------------------------------------------------------
// Scenario 6: Detailed response mode
// ---------------------------------------------------------------------------

describe('E2E — response_mode=detailed', () => {
  it('detailed mode reflected in response body', async () => {
    const res = await POST(chatRequest({ query: 'SBI Bluechip Fund comprehensive review', response_mode: 'detailed' }))
    const body = await res.json()
    expect(body.response_mode).toBe('detailed')
  })
})

// ---------------------------------------------------------------------------
// Scenario 7: Gemini self-refuses (insufficient signal in Gemini text)
// ---------------------------------------------------------------------------

describe('E2E — Gemini self-refuses', () => {
  it('Gemini insufficient signal → insufficient_context=true, is_refusal=false', async () => {
    mockGeminiGenerate.mockResolvedValue({
      text: "I don't have enough information in the provided context to answer this accurately.",
      usage: { prompt_tokens: 100, completion_tokens: 30, total_tokens: 130 },
    })
    const res = await POST(chatRequest({ query: 'ICICI Prudential Technology Fund latest NAV breakdown' }))
    const body = await res.json()
    expect(body.insufficient_context).toBe(true)
    expect(body.is_refusal).toBe(false)
  })
})

// ---------------------------------------------------------------------------
// Scenario 8: Rate limiting
// ---------------------------------------------------------------------------

describe('E2E — rate limiting', () => {
  it('returns 429 when rate limit is exceeded', async () => {
    mockRateLimitCheck.mockReturnValue(false)
    const res = await POST(chatRequest({ query: 'SBI Bluechip Fund returns' }))
    expect(res.status).toBe(429)
  })

  it('429 response includes Retry-After header', async () => {
    mockRateLimitCheck.mockReturnValue(false)
    const res = await POST(chatRequest({ query: 'SBI Bluechip Fund returns' }))
    expect(res.headers.get('retry-after')).toBe('60')
  })

  it('429 response body has RATE_LIMIT_EXCEEDED code', async () => {
    mockRateLimitCheck.mockReturnValue(false)
    const res = await POST(chatRequest({ query: 'SBI Bluechip Fund returns' }))
    const body = await res.json()
    expect(body.code).toBe('RATE_LIMIT_EXCEEDED')
  })
})

// ---------------------------------------------------------------------------
// Scenario 9: Input validation (HTTP boundary)
// ---------------------------------------------------------------------------

describe('E2E — input validation', () => {
  it('missing query → 422 VALIDATION_ERROR', async () => {
    const res = await POST(chatRequest({}))
    expect(res.status).toBe(422)
    const body = await res.json()
    expect(body.code).toBe('VALIDATION_ERROR')
  })

  it('whitespace-only query → 422 VALIDATION_ERROR', async () => {
    const res = await POST(chatRequest({ query: '   ' }))
    expect(res.status).toBe(422)
    const body = await res.json()
    expect(body.code).toBe('VALIDATION_ERROR')
  })

  it('query over 1000 chars → 422', async () => {
    const res = await POST(chatRequest({ query: 'a'.repeat(1001) }))
    expect(res.status).toBe(422)
  })

  it('invalid response_mode → 422', async () => {
    const res = await POST(chatRequest({ query: 'SBI Bluechip Fund', response_mode: 'super_detailed' }))
    expect(res.status).toBe(422)
  })

  it('non-JSON body → 400', async () => {
    const req = new Request('http://localhost/api/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-forwarded-for': '10.0.0.99' },
      body: 'not json at all',
    })
    const res = await POST(req)
    expect(res.status).toBe(400)
  })
})

// ---------------------------------------------------------------------------
// Scenario 10: Service errors → 503
// ---------------------------------------------------------------------------

describe('E2E — service error handling', () => {
  it('Qdrant connection error → 503', async () => {
    mockSearchFn.mockRejectedValue(new Error('ECONNREFUSED connect to qdrant'))
    const res = await POST(chatRequest({ query: 'SBI Bluechip Fund expense ratio' }))
    expect(res.status).toBe(503)
  })

  it('Gemini quota error → 503', async () => {
    mockSearchFn.mockResolvedValue([VALID_SEARCH_RESULT])
    mockGeminiGenerate.mockRejectedValue(new Error('quota exceeded for Gemini API'))
    const res = await POST(chatRequest({ query: 'SBI Bluechip Fund returns analysis' }))
    expect(res.status).toBe(503)
  })

  it('service error response has SERVICE_UNAVAILABLE code', async () => {
    mockSearchFn.mockRejectedValue(new Error('timeout connecting to qdrant'))
    const res = await POST(chatRequest({ query: 'HDFC Flexi Cap Fund NAV' }))
    const body = await res.json()
    expect(body.code).toBe('SERVICE_UNAVAILABLE')
  })
})
