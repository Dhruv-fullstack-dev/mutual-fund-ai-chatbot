import { describe, it, expect, vi, afterEach } from 'vitest'
import { RateLimiter } from '@/lib/api/rate-limiter'

afterEach(() => {
  vi.useRealTimers()
})

describe('RateLimiter — basic allow/deny', () => {
  it('allows requests under the limit', () => {
    const limiter = new RateLimiter({ windowMs: 60_000, maxRequests: 3 })
    expect(limiter.check('ip1')).toBe(true)
    expect(limiter.check('ip1')).toBe(true)
    expect(limiter.check('ip1')).toBe(true)
  })

  it('denies the request that exceeds the limit', () => {
    const limiter = new RateLimiter({ windowMs: 60_000, maxRequests: 2 })
    limiter.check('ip1')
    limiter.check('ip1')
    expect(limiter.check('ip1')).toBe(false)
  })

  it('tracks different keys independently', () => {
    const limiter = new RateLimiter({ windowMs: 60_000, maxRequests: 1 })
    expect(limiter.check('ip1')).toBe(true)
    expect(limiter.check('ip2')).toBe(true) // different key — not affected
    expect(limiter.check('ip1')).toBe(false) // ip1 exhausted
  })

  it('continues to deny after limit is exceeded', () => {
    const limiter = new RateLimiter({ windowMs: 60_000, maxRequests: 1 })
    limiter.check('ip1')
    expect(limiter.check('ip1')).toBe(false)
    expect(limiter.check('ip1')).toBe(false)
  })
})

describe('RateLimiter — window expiry', () => {
  it('allows requests again after the window expires', () => {
    vi.useFakeTimers()
    const limiter = new RateLimiter({ windowMs: 1_000, maxRequests: 1 })
    limiter.check('ip1')
    expect(limiter.check('ip1')).toBe(false)

    vi.advanceTimersByTime(1_001)
    expect(limiter.check('ip1')).toBe(true) // window reset
  })

  it('only counts requests within the window', () => {
    vi.useFakeTimers()
    const limiter = new RateLimiter({ windowMs: 2_000, maxRequests: 2 })
    limiter.check('ip1') // t=0
    vi.advanceTimersByTime(1_500)
    limiter.check('ip1') // t=1500 — both requests in window, limit hit
    expect(limiter.check('ip1')).toBe(false)

    vi.advanceTimersByTime(600) // t=2100 — first request (t=0) has expired
    expect(limiter.check('ip1')).toBe(true) // only 1 request in window now
  })
})

describe('RateLimiter — getRemainingRequests', () => {
  it('returns max when no requests made', () => {
    const limiter = new RateLimiter({ windowMs: 60_000, maxRequests: 5 })
    expect(limiter.getRemainingRequests('ip1')).toBe(5)
  })

  it('decrements correctly as requests are made', () => {
    const limiter = new RateLimiter({ windowMs: 60_000, maxRequests: 5 })
    limiter.check('ip1')
    limiter.check('ip1')
    expect(limiter.getRemainingRequests('ip1')).toBe(3)
  })

  it('returns 0 when limit is exhausted', () => {
    const limiter = new RateLimiter({ windowMs: 60_000, maxRequests: 2 })
    limiter.check('ip1')
    limiter.check('ip1')
    limiter.check('ip1') // denied, but count doesn't go below 0
    expect(limiter.getRemainingRequests('ip1')).toBe(0)
  })
})

describe('RateLimiter — reset', () => {
  it('reset(key) clears only the specified key', () => {
    const limiter = new RateLimiter({ windowMs: 60_000, maxRequests: 1 })
    limiter.check('ip1')
    limiter.check('ip2')
    limiter.reset('ip1')
    expect(limiter.check('ip1')).toBe(true)  // reset
    expect(limiter.check('ip2')).toBe(false) // ip2 still exhausted
  })

  it('reset() with no argument clears all keys', () => {
    const limiter = new RateLimiter({ windowMs: 60_000, maxRequests: 1 })
    limiter.check('ip1')
    limiter.check('ip2')
    limiter.reset()
    expect(limiter.check('ip1')).toBe(true)
    expect(limiter.check('ip2')).toBe(true)
  })

  it('getRemainingRequests returns max after reset', () => {
    const limiter = new RateLimiter({ windowMs: 60_000, maxRequests: 3 })
    limiter.check('ip1')
    limiter.check('ip1')
    limiter.reset('ip1')
    expect(limiter.getRemainingRequests('ip1')).toBe(3)
  })
})
