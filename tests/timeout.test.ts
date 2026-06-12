import { describe, it, expect, vi, afterEach } from 'vitest'
import { withTimeout, TimeoutError } from '@/lib/reliability/timeout'

afterEach(() => {
  vi.useRealTimers()
})

// ---------------------------------------------------------------------------
// success path
// ---------------------------------------------------------------------------

describe('withTimeout — success path', () => {
  it('resolves with the fn result when completed before timeout', async () => {
    const result = await withTimeout(() => Promise.resolve('done'), 5_000)
    expect(result).toBe('done')
  })

  it('resolves with numeric values', async () => {
    const result = await withTimeout(() => Promise.resolve(42), 5_000)
    expect(result).toBe(42)
  })

  it('resolves with complex objects', async () => {
    const obj = { a: 1, b: 'hello' }
    const result = await withTimeout(() => Promise.resolve(obj), 5_000)
    expect(result).toEqual(obj)
  })
})

// ---------------------------------------------------------------------------
// timeout path
// ---------------------------------------------------------------------------

describe('withTimeout — timeout path', () => {
  it('rejects with TimeoutError when fn exceeds timeout', async () => {
    vi.useFakeTimers()
    const slow = new Promise<string>((r) => setTimeout(() => r('late'), 10_000))
    const racePromise = withTimeout(() => slow, 1_000)

    vi.advanceTimersByTime(2_000)
    await expect(racePromise).rejects.toBeInstanceOf(TimeoutError)
  })

  it('TimeoutError message includes the timeout duration', async () => {
    vi.useFakeTimers()
    const slow = new Promise<string>((r) => setTimeout(() => r('late'), 10_000))
    const racePromise = withTimeout(() => slow, 3_000)

    vi.advanceTimersByTime(4_000)
    await expect(racePromise).rejects.toThrow('3000ms')
  })

  it('TimeoutError has name TimeoutError', async () => {
    vi.useFakeTimers()
    const slow = new Promise<never>((_, rej) => setTimeout(() => rej(new Error('slow')), 10_000))
    const racePromise = withTimeout(() => slow, 500)

    vi.advanceTimersByTime(1_000)
    try {
      await racePromise
    } catch (err) {
      expect((err as Error).name).toBe('TimeoutError')
    }
  })
})

// ---------------------------------------------------------------------------
// error propagation
// ---------------------------------------------------------------------------

describe('withTimeout — error propagation', () => {
  it('propagates fn rejection when it rejects before timeout', async () => {
    await expect(
      withTimeout(() => Promise.reject(new Error('fn error')), 5_000),
    ).rejects.toThrow('fn error')
  })

  it('does not wrap fn errors in TimeoutError', async () => {
    await expect(
      withTimeout(() => Promise.reject(new Error('fn error')), 5_000),
    ).rejects.not.toBeInstanceOf(TimeoutError)
  })
})
