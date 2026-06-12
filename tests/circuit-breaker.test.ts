import { describe, it, expect, vi, afterEach } from 'vitest'
import { CircuitBreaker, CircuitBreakerError } from '@/lib/reliability/circuit-breaker'

afterEach(() => {
  vi.useRealTimers()
})

// ---------------------------------------------------------------------------
// initial state
// ---------------------------------------------------------------------------

describe('CircuitBreaker — initial state', () => {
  it('starts in closed state', () => {
    const cb = new CircuitBreaker('test')
    expect(cb.getState()).toBe('closed')
  })

  it('executes fn and returns result when closed', async () => {
    const cb = new CircuitBreaker('test')
    const result = await cb.execute(() => Promise.resolve('hello'))
    expect(result).toBe('hello')
  })
})

// ---------------------------------------------------------------------------
// failure accumulation and opening
// ---------------------------------------------------------------------------

describe('CircuitBreaker — opening on failures', () => {
  it('stays closed if failures are below threshold', async () => {
    const cb = new CircuitBreaker('test', { failureThreshold: 5, successThreshold: 2, timeoutMs: 30_000 })
    for (let i = 0; i < 4; i++) {
      await expect(cb.execute(() => Promise.reject(new Error('fail')))).rejects.toThrow('fail')
    }
    expect(cb.getState()).toBe('closed')
  })

  it('opens after reaching failureThreshold', async () => {
    const cb = new CircuitBreaker('test', { failureThreshold: 3, successThreshold: 2, timeoutMs: 30_000 })
    for (let i = 0; i < 3; i++) {
      await expect(cb.execute(() => Promise.reject(new Error('fail')))).rejects.toThrow()
    }
    expect(cb.getState()).toBe('open')
  })

  it('throws CircuitBreakerError when open', async () => {
    const cb = new CircuitBreaker('test', { failureThreshold: 1, successThreshold: 2, timeoutMs: 30_000 })
    await expect(cb.execute(() => Promise.reject(new Error('fail')))).rejects.toThrow()
    await expect(cb.execute(() => Promise.resolve('ok'))).rejects.toBeInstanceOf(CircuitBreakerError)
  })

  it('does not call fn when open', async () => {
    const cb = new CircuitBreaker('test', { failureThreshold: 1, successThreshold: 2, timeoutMs: 30_000 })
    await expect(cb.execute(() => Promise.reject(new Error('fail')))).rejects.toThrow()
    const fn = vi.fn().mockResolvedValue('ok')
    await expect(cb.execute(fn)).rejects.toBeInstanceOf(CircuitBreakerError)
    expect(fn).not.toHaveBeenCalled()
  })

  it('resets failure count on success in closed state', async () => {
    const cb = new CircuitBreaker('test', { failureThreshold: 3, successThreshold: 2, timeoutMs: 30_000 })
    await expect(cb.execute(() => Promise.reject(new Error('fail')))).rejects.toThrow()
    await expect(cb.execute(() => Promise.reject(new Error('fail')))).rejects.toThrow()
    // Success resets the counter
    await cb.execute(() => Promise.resolve('ok'))
    // These 2 new failures won't open the circuit (counter was reset to 0 on success)
    await expect(cb.execute(() => Promise.reject(new Error('fail')))).rejects.toThrow()
    await expect(cb.execute(() => Promise.reject(new Error('fail')))).rejects.toThrow()
    expect(cb.getState()).toBe('closed')
  })
})

// ---------------------------------------------------------------------------
// half-open transition
// ---------------------------------------------------------------------------

describe('CircuitBreaker — half-open transition', () => {
  it('transitions to half-open after timeoutMs elapses', async () => {
    vi.useFakeTimers()
    const cb = new CircuitBreaker('test', { failureThreshold: 1, successThreshold: 2, timeoutMs: 5_000 })
    await expect(cb.execute(() => Promise.reject(new Error('fail')))).rejects.toThrow()
    expect(cb.getState()).toBe('open')

    vi.advanceTimersByTime(6_000)
    expect(cb.getState()).toBe('half-open')
  })

  it('stays open if timeoutMs has not elapsed', async () => {
    vi.useFakeTimers()
    const cb = new CircuitBreaker('test', { failureThreshold: 1, successThreshold: 2, timeoutMs: 5_000 })
    await expect(cb.execute(() => Promise.reject(new Error('fail')))).rejects.toThrow()
    vi.advanceTimersByTime(4_000)
    expect(cb.getState()).toBe('open')
  })

  it('closes after successThreshold successes in half-open', async () => {
    vi.useFakeTimers()
    const cb = new CircuitBreaker('test', { failureThreshold: 1, successThreshold: 2, timeoutMs: 1_000 })
    await expect(cb.execute(() => Promise.reject(new Error('fail')))).rejects.toThrow()
    vi.advanceTimersByTime(2_000)

    // Two successes in half-open → closed
    await cb.execute(() => Promise.resolve('ok'))
    await cb.execute(() => Promise.resolve('ok'))
    expect(cb.getState()).toBe('closed')
  })

  it('opens again on failure in half-open', async () => {
    vi.useFakeTimers()
    const cb = new CircuitBreaker('test', { failureThreshold: 1, successThreshold: 2, timeoutMs: 1_000 })
    await expect(cb.execute(() => Promise.reject(new Error('fail')))).rejects.toThrow()
    vi.advanceTimersByTime(2_000)

    // One success then failure in half-open → open again
    await cb.execute(() => Promise.resolve('ok'))
    await expect(cb.execute(() => Promise.reject(new Error('fail')))).rejects.toThrow()
    expect(cb.getState()).toBe('open')
  })
})

// ---------------------------------------------------------------------------
// reset
// ---------------------------------------------------------------------------

describe('CircuitBreaker — reset()', () => {
  it('resets to closed state from open', async () => {
    const cb = new CircuitBreaker('test', { failureThreshold: 1, successThreshold: 2, timeoutMs: 30_000 })
    await expect(cb.execute(() => Promise.reject(new Error('fail')))).rejects.toThrow()
    expect(cb.getState()).toBe('open')
    cb.reset()
    expect(cb.getState()).toBe('closed')
  })

  it('can execute successfully after reset', async () => {
    const cb = new CircuitBreaker('test', { failureThreshold: 1, successThreshold: 2, timeoutMs: 30_000 })
    await expect(cb.execute(() => Promise.reject(new Error('fail')))).rejects.toThrow()
    cb.reset()
    const result = await cb.execute(() => Promise.resolve('recovered'))
    expect(result).toBe('recovered')
  })

  it('CircuitBreakerError has the correct name property', async () => {
    const cb = new CircuitBreaker('my-service', { failureThreshold: 1, successThreshold: 2, timeoutMs: 30_000 })
    await expect(cb.execute(() => Promise.reject(new Error('fail')))).rejects.toThrow()
    try {
      await cb.execute(() => Promise.resolve('ok'))
    } catch (err) {
      expect(err).toBeInstanceOf(CircuitBreakerError)
      expect((err as Error).name).toBe('CircuitBreakerError')
      expect((err as Error).message).toContain('my-service')
    }
  })
})
