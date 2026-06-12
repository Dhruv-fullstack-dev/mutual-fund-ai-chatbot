export type CircuitState = 'closed' | 'open' | 'half-open'

export interface CircuitBreakerOptions {
  failureThreshold: number
  successThreshold: number
  timeoutMs: number
}

export class CircuitBreakerError extends Error {
  constructor(name: string) {
    super(`Circuit breaker '${name}' is open — service unavailable`)
    this.name = 'CircuitBreakerError'
  }
}

const DEFAULT_OPTIONS: CircuitBreakerOptions = {
  failureThreshold: 5,
  successThreshold: 2,
  timeoutMs: 30_000,
}

export class CircuitBreaker {
  private state: CircuitState = 'closed'
  private failureCount = 0
  private successCount = 0
  private lastFailureTime: number | null = null
  private readonly name: string
  private readonly options: CircuitBreakerOptions

  constructor(name: string, options: Partial<CircuitBreakerOptions> = {}) {
    this.name = name
    this.options = { ...DEFAULT_OPTIONS, ...options }
  }

  getState(): CircuitState {
    if (
      this.state === 'open' &&
      this.lastFailureTime !== null &&
      Date.now() - this.lastFailureTime >= this.options.timeoutMs
    ) {
      this.state = 'half-open'
      this.successCount = 0
    }
    return this.state
  }

  async execute<T>(fn: () => Promise<T>): Promise<T> {
    const currentState = this.getState()

    if (currentState === 'open') {
      throw new CircuitBreakerError(this.name)
    }

    try {
      const result = await fn()
      this.onSuccess()
      return result
    } catch (err) {
      this.onFailure()
      throw err
    }
  }

  private onSuccess(): void {
    if (this.state === 'half-open') {
      this.successCount++
      if (this.successCount >= this.options.successThreshold) {
        this.state = 'closed'
        this.failureCount = 0
        this.successCount = 0
        this.lastFailureTime = null
      }
    } else {
      this.failureCount = 0
    }
  }

  private onFailure(): void {
    this.lastFailureTime = Date.now()
    if (this.state === 'half-open') {
      this.state = 'open'
      this.successCount = 0
    } else {
      this.failureCount++
      if (this.failureCount >= this.options.failureThreshold) {
        this.state = 'open'
      }
    }
  }

  reset(): void {
    this.state = 'closed'
    this.failureCount = 0
    this.successCount = 0
    this.lastFailureTime = null
  }
}
