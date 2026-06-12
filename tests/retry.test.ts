import { describe, it, expect, vi } from 'vitest'
import { withRetry, isTransientError } from '@/lib/reliability/retry'

// ---------------------------------------------------------------------------
// withRetry — success path
// ---------------------------------------------------------------------------

describe('withRetry — success path', () => {
  it('returns the result of fn on first attempt', async () => {
    const fn = vi.fn().mockResolvedValue('ok')
    const result = await withRetry(fn, { maxAttempts: 3, baseDelayMs: 0 })
    expect(result).toBe('ok')
    expect(fn).toHaveBeenCalledTimes(1)
  })

  it('does not retry if the first call succeeds', async () => {
    const fn = vi.fn().mockResolvedValue(42)
    await withRetry(fn, { maxAttempts: 5, baseDelayMs: 0 })
    expect(fn).toHaveBeenCalledTimes(1)
  })
})

// ---------------------------------------------------------------------------
// withRetry — failure and retry
// ---------------------------------------------------------------------------

describe('withRetry — failure and retry', () => {
  it('retries after failure and succeeds on second attempt', async () => {
    let callCount = 0
    const fn = vi.fn().mockImplementation(async () => {
      callCount++
      if (callCount === 1) throw new Error('first fail')
      return 'success'
    })
    const result = await withRetry(fn, { maxAttempts: 3, baseDelayMs: 0 })
    expect(result).toBe('success')
    expect(fn).toHaveBeenCalledTimes(2)
  })

  it('throws after exhausting maxAttempts', async () => {
    const fn = vi.fn().mockRejectedValue(new Error('persistent error'))
    await expect(withRetry(fn, { maxAttempts: 3, baseDelayMs: 0 })).rejects.toThrow('persistent error')
    expect(fn).toHaveBeenCalledTimes(3)
  })

  it('throws immediately when maxAttempts is 1', async () => {
    const fn = vi.fn().mockRejectedValue(new Error('fail'))
    await expect(withRetry(fn, { maxAttempts: 1, baseDelayMs: 0 })).rejects.toThrow('fail')
    expect(fn).toHaveBeenCalledTimes(1)
  })

  it('does not retry when shouldRetry returns false', async () => {
    const fn = vi.fn().mockRejectedValue(new Error('not retryable'))
    await expect(
      withRetry(fn, { maxAttempts: 5, baseDelayMs: 0, shouldRetry: () => false }),
    ).rejects.toThrow('not retryable')
    expect(fn).toHaveBeenCalledTimes(1)
  })

  it('passes the error and attempt number to shouldRetry', async () => {
    const shouldRetry = vi.fn().mockReturnValue(false)
    const fn = vi.fn().mockRejectedValue(new Error('boom'))
    await expect(withRetry(fn, { maxAttempts: 3, baseDelayMs: 0, shouldRetry })).rejects.toThrow()
    expect(shouldRetry).toHaveBeenCalledWith(expect.any(Error), 1)
  })

  it('wraps non-Error rejections in an Error', async () => {
    const fn = vi.fn().mockRejectedValue('string error')
    await expect(withRetry(fn, { maxAttempts: 1, baseDelayMs: 0 })).rejects.toThrow('string error')
  })

  it('respects maxDelayMs cap', async () => {
    const fn = vi.fn().mockRejectedValue(new Error('fail'))
    // baseDelayMs: 1000, maxDelayMs: 1 means delay is capped to 1ms — so 0 in practice
    // We just verify the function completes in reasonable time
    const start = Date.now()
    await expect(
      withRetry(fn, { maxAttempts: 3, baseDelayMs: 1000, maxDelayMs: 1 }),
    ).rejects.toThrow()
    expect(Date.now() - start).toBeLessThan(200)
  })
})

// ---------------------------------------------------------------------------
// isTransientError
// ---------------------------------------------------------------------------

describe('isTransientError', () => {
  it.each([
    ['ECONNREFUSED: connection refused', true],
    ['ECONNRESET: socket hang up', true],
    ['ETIMEDOUT: request timed out', true],
    ['ENOTFOUND: host not found', true],
    ['socket hang up', true],
    ['503 Service Unavailable', true],
    ['service unavailable', true],
    ['request timeout exceeded', true],
    ['network error occurred', true],
  ])('correctly classifies "%s" as transient=%s', (message, expected) => {
    expect(isTransientError(new Error(message))).toBe(expected)
  })

  it.each([
    ['Unexpected null reference'],
    ['Invalid JSON body'],
    ['VALIDATION_ERROR'],
    ['permission denied'],
  ])('returns false for non-transient error: %s', (message) => {
    expect(isTransientError(new Error(message))).toBe(false)
  })
})
