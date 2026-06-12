export interface RateLimiterOptions {
  windowMs: number
  maxRequests: number
}

export class RateLimiter {
  private readonly store = new Map<string, number[]>()
  private readonly windowMs: number
  private readonly maxRequests: number

  constructor(options: RateLimiterOptions) {
    this.windowMs = options.windowMs
    this.maxRequests = options.maxRequests
  }

  check(key: string): boolean {
    const now = Date.now()
    const timestamps = (this.store.get(key) ?? []).filter(t => now - t < this.windowMs)
    if (timestamps.length >= this.maxRequests) {
      this.store.set(key, timestamps)
      return false
    }
    timestamps.push(now)
    this.store.set(key, timestamps)
    return true
  }

  getRemainingRequests(key: string): number {
    const now = Date.now()
    const timestamps = (this.store.get(key) ?? []).filter(t => now - t < this.windowMs)
    return Math.max(0, this.maxRequests - timestamps.length)
  }

  reset(key?: string): void {
    if (key !== undefined) {
      this.store.delete(key)
    } else {
      this.store.clear()
    }
  }
}
