import { describe, it, expect, vi, beforeEach } from 'vitest'
import fs from 'fs'
import path from 'path'
import { maskIp } from '@/lib/observability/trace'
import { generateTraceId } from '@/lib/observability/trace'

const ROOT = path.resolve(__dirname, '..')

// ---------------------------------------------------------------------------
// IP masking
// ---------------------------------------------------------------------------

describe('maskIp — IPv4', () => {
  it('masks last two octets of a standard IPv4 address', () => {
    expect(maskIp('1.2.3.4')).toBe('1.2.x.x')
  })

  it('preserves first two octets', () => {
    expect(maskIp('192.168.100.200')).toBe('192.168.x.x')
  })

  it('returns unknown for "unknown"', () => {
    expect(maskIp('unknown')).toBe('unknown')
  })

  it('returns unknown for empty string', () => {
    expect(maskIp('')).toBe('unknown')
  })
})

describe('maskIp — IPv6', () => {
  it('keeps first 4 groups and masks the rest', () => {
    const result = maskIp('2001:db8:85a3:0000:0000:8a2e:0370:7334')
    expect(result).toBe('2001:db8:85a3:0000:xxxx:xxxx:xxxx:xxxx')
  })

  it('handles compressed IPv6', () => {
    const result = maskIp('2001:db8:85a3::8a2e')
    // Parts split on ':' = ['2001', 'db8', '85a3', '', '8a2e'] — length 5 >= 4
    expect(result).toContain('xxxx:xxxx:xxxx:xxxx')
  })
})

// ---------------------------------------------------------------------------
// Trace ID format
// ---------------------------------------------------------------------------

describe('generateTraceId', () => {
  it('generates a string containing a dash', () => {
    const id = generateTraceId()
    expect(id).toContain('-')
  })

  it('generates unique IDs on consecutive calls', () => {
    const ids = new Set(Array.from({ length: 20 }, generateTraceId))
    expect(ids.size).toBeGreaterThan(15)
  })

  it('generates IDs with base36 timestamp prefix', () => {
    const id = generateTraceId()
    const [ts] = id.split('-')
    expect(ts).toBeTruthy()
    expect(parseInt(ts, 36)).toBeGreaterThan(0)
  })
})

// ---------------------------------------------------------------------------
// Content Security Policy in next.config.ts
// ---------------------------------------------------------------------------

describe('next.config.ts — Content Security Policy', () => {
  const configPath = path.join(ROOT, 'next.config.ts')
  const content = fs.readFileSync(configPath, 'utf-8')

  it('includes Content-Security-Policy header', () => {
    expect(content).toContain('Content-Security-Policy')
  })

  it('CSP includes default-src directive', () => {
    expect(content).toContain("default-src 'self'")
  })

  it("CSP includes frame-ancestors 'none'", () => {
    expect(content).toContain("frame-ancestors 'none'")
  })

  it("CSP includes object-src 'none'", () => {
    expect(content).toContain("object-src 'none'")
  })

  it("CSP includes base-uri 'self'", () => {
    expect(content).toContain("base-uri 'self'")
  })

  it("CSP includes form-action 'self'", () => {
    expect(content).toContain("form-action 'self'")
  })

  it('CSP allows Google Fonts stylesheet (layout.tsx uses Inter font)', () => {
    expect(content).toContain('https://fonts.googleapis.com')
  })

  it('CSP allows Google Fonts files from fonts.gstatic.com', () => {
    expect(content).toContain('https://fonts.gstatic.com')
  })
})

// ---------------------------------------------------------------------------
// Chat route — X-Trace-Id header
// ---------------------------------------------------------------------------

const mockRagRun = vi.hoisted(() => vi.fn())
const mockAnswerRun = vi.hoisted(() => vi.fn())
const mockRateLimiterCheck = vi.hoisted(() => vi.fn().mockReturnValue(true))

vi.mock('@/lib/api/services', () => ({
  getRagPipeline: () => ({ run: mockRagRun }),
  getAnswerPipeline: () => ({ run: mockAnswerRun }),
  chatRateLimiter: { check: mockRateLimiterCheck },
}))

import { POST } from '@/app/api/chat/route'

function chatRequest(body: unknown): Request {
  return new Request('http://localhost/api/chat', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-forwarded-for': '1.2.3.4' },
    body: JSON.stringify(body),
  })
}

beforeEach(() => {
  vi.clearAllMocks()
  mockRateLimiterCheck.mockReturnValue(true)
  mockRagRun.mockResolvedValue({
    query: 'test',
    query_type: 'mutual_fund_query',
    resolved_fund: null,
    chunks: [],
    citations: [],
    confidence_score: 0.9,
    insufficient_context: false,
    retrieval_stats: { vector_results: 0, bm25_results: 0, merged_results: 0, reranked_results: 0 },
  })
  mockAnswerRun.mockResolvedValue({
    query: 'test',
    answer: 'Test answer.',
    answer_mode: 'short',
    citations: [],
    confidence_score: 0.9,
    token_usage: { prompt_tokens: 50, completion_tokens: 25, total_tokens: 75 },
    model: 'gemini-2.5-flash',
    query_type: 'mutual_fund_query',
    insufficient_context: false,
    is_refusal: false,
    refusal_reason: null,
  })
})

describe('POST /api/chat — X-Trace-Id header', () => {
  it('includes X-Trace-Id header on successful response', async () => {
    const res = await POST(chatRequest({ query: 'test' }))
    expect(res.status).toBe(200)
    expect(res.headers.get('x-trace-id')).toBeTruthy()
  })

  it('X-Trace-Id format is timestamp-rand', () => {
    // trace IDs look like "lkj4abc-xyz1234"
    return POST(chatRequest({ query: 'test' })).then((res) => {
      const id = res.headers.get('x-trace-id')
      expect(id).toMatch(/^[a-z0-9]+-[a-z0-9]+$/)
    })
  })

  it('includes X-Trace-Id header even on error responses', async () => {
    mockRagRun.mockRejectedValue(new Error('ECONNREFUSED'))
    const res = await POST(chatRequest({ query: 'test' }))
    expect(res.status).toBe(503)
    expect(res.headers.get('x-trace-id')).toBeTruthy()
  })

  it('includes X-Trace-Id header on rate limit response', async () => {
    mockRateLimiterCheck.mockReturnValue(false)
    const res = await POST(chatRequest({ query: 'test' }))
    expect(res.status).toBe(429)
    expect(res.headers.get('x-trace-id')).toBeTruthy()
  })

  it('each request gets a unique trace ID', async () => {
    const r1 = await POST(chatRequest({ query: 'test' }))
    const r2 = await POST(chatRequest({ query: 'test' }))
    const id1 = r1.headers.get('x-trace-id')
    const id2 = r2.headers.get('x-trace-id')
    expect(id1).not.toBe(id2)
  })
})
