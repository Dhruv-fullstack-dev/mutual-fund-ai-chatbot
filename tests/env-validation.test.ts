import { describe, it, expect, afterEach, vi } from 'vitest'
import { validateEnv, validateStartup, getEnvErrors } from '@/lib/env'

afterEach(() => {
  vi.unstubAllEnvs()
})

function setValidEnv() {
  vi.stubEnv('GEMINI_API_KEY', 'test-gemini-key')
  vi.stubEnv('QDRANT_URL', 'https://my-cluster.qdrant.io')
}

// ---------------------------------------------------------------------------
// validateEnv — happy path
// ---------------------------------------------------------------------------

describe('validateEnv — valid environment', () => {
  it('returns parsed env when all required vars are set', () => {
    setValidEnv()
    const env = validateEnv()
    expect(env.GEMINI_API_KEY).toBe('test-gemini-key')
    expect(env.QDRANT_URL).toBe('https://my-cluster.qdrant.io')
  })

  it('returns default LOG_LEVEL of info when not set', () => {
    setValidEnv()
    const env = validateEnv()
    expect(env.LOG_LEVEL).toBe('info')
  })

  it('accepts overridden LOG_LEVEL=debug', () => {
    setValidEnv()
    vi.stubEnv('LOG_LEVEL', 'debug')
    const env = validateEnv()
    expect(env.LOG_LEVEL).toBe('debug')
  })

  it('accepts overridden LOG_LEVEL=error', () => {
    setValidEnv()
    vi.stubEnv('LOG_LEVEL', 'error')
    const env = validateEnv()
    expect(env.LOG_LEVEL).toBe('error')
  })

  it('QDRANT_API_KEY is optional — does not throw when absent', () => {
    setValidEnv()
    expect(() => validateEnv()).not.toThrow()
  })

  it('QDRANT_API_KEY is included when provided', () => {
    setValidEnv()
    vi.stubEnv('QDRANT_API_KEY', 'secret-api-key')
    const env = validateEnv()
    expect(env.QDRANT_API_KEY).toBe('secret-api-key')
  })

  it('NEXT_PUBLIC_APP_URL is optional', () => {
    setValidEnv()
    expect(() => validateEnv()).not.toThrow()
  })
})

// ---------------------------------------------------------------------------
// validateEnv — GEMINI_API_KEY failures
// ---------------------------------------------------------------------------

describe('validateEnv — GEMINI_API_KEY validation', () => {
  it('throws when GEMINI_API_KEY is empty string', () => {
    vi.stubEnv('GEMINI_API_KEY', '')
    vi.stubEnv('QDRANT_URL', 'https://my-cluster.qdrant.io')
    expect(() => validateEnv()).toThrow()
  })

  it('error message mentions GEMINI_API_KEY', () => {
    vi.stubEnv('GEMINI_API_KEY', '')
    vi.stubEnv('QDRANT_URL', 'https://my-cluster.qdrant.io')
    expect(() => validateEnv()).toThrow('GEMINI_API_KEY')
  })
})

// ---------------------------------------------------------------------------
// validateEnv — QDRANT_URL failures
// ---------------------------------------------------------------------------

describe('validateEnv — QDRANT_URL validation', () => {
  it('throws when QDRANT_URL is not a valid URL', () => {
    vi.stubEnv('GEMINI_API_KEY', 'test-key')
    vi.stubEnv('QDRANT_URL', 'not-a-url')
    expect(() => validateEnv()).toThrow()
  })

  it('error message mentions QDRANT_URL', () => {
    vi.stubEnv('GEMINI_API_KEY', 'test-key')
    vi.stubEnv('QDRANT_URL', 'not-a-url')
    expect(() => validateEnv()).toThrow('QDRANT_URL')
  })

  it('accepts http:// URLs (local dev)', () => {
    vi.stubEnv('GEMINI_API_KEY', 'test-key')
    vi.stubEnv('QDRANT_URL', 'http://localhost:6333')
    expect(() => validateEnv()).not.toThrow()
  })

  it('accepts https:// URLs (Qdrant Cloud)', () => {
    vi.stubEnv('GEMINI_API_KEY', 'test-key')
    vi.stubEnv('QDRANT_URL', 'https://cluster.us-east.gcp.cloud.qdrant.io')
    expect(() => validateEnv()).not.toThrow()
  })
})

// ---------------------------------------------------------------------------
// validateEnv — LOG_LEVEL failures
// ---------------------------------------------------------------------------

describe('validateEnv — LOG_LEVEL validation', () => {
  it('throws when LOG_LEVEL is an unrecognised value', () => {
    setValidEnv()
    vi.stubEnv('LOG_LEVEL', 'verbose')
    expect(() => validateEnv()).toThrow()
  })
})

// ---------------------------------------------------------------------------
// getEnvErrors
// ---------------------------------------------------------------------------

describe('getEnvErrors', () => {
  it('returns empty array when env is valid', () => {
    setValidEnv()
    expect(getEnvErrors()).toEqual([])
  })

  it('returns error strings when GEMINI_API_KEY is missing', () => {
    vi.stubEnv('GEMINI_API_KEY', '')
    vi.stubEnv('QDRANT_URL', 'https://my-cluster.qdrant.io')
    const errors = getEnvErrors()
    expect(errors.length).toBeGreaterThan(0)
    expect(errors.some((e) => e.includes('GEMINI_API_KEY'))).toBe(true)
  })

  it('lists multiple errors when multiple vars are invalid', () => {
    vi.stubEnv('GEMINI_API_KEY', '')
    vi.stubEnv('QDRANT_URL', 'bad-url')
    const errors = getEnvErrors()
    expect(errors.length).toBeGreaterThanOrEqual(2)
  })
})

// ---------------------------------------------------------------------------
// validateStartup
// ---------------------------------------------------------------------------

describe('validateStartup', () => {
  it('does not throw in test environment even when vars are missing', () => {
    vi.stubEnv('NODE_ENV', 'test')
    vi.stubEnv('GEMINI_API_KEY', '')
    expect(() => validateStartup()).not.toThrow()
  })

  it('throws in production when GEMINI_API_KEY is missing', () => {
    vi.stubEnv('NODE_ENV', 'production')
    vi.stubEnv('GEMINI_API_KEY', '')
    vi.stubEnv('QDRANT_URL', 'https://my-cluster.qdrant.io')
    expect(() => validateStartup()).toThrow()
  })

  it('does not throw in production when all required vars are set', () => {
    vi.stubEnv('NODE_ENV', 'production')
    vi.stubEnv('GEMINI_API_KEY', 'prod-api-key')
    vi.stubEnv('QDRANT_URL', 'https://my-cluster.qdrant.io')
    expect(() => validateStartup()).not.toThrow()
  })

  it('does not throw in development even when vars are missing (warns instead)', () => {
    vi.stubEnv('NODE_ENV', 'development')
    vi.stubEnv('GEMINI_API_KEY', '')
    vi.stubEnv('QDRANT_URL', 'https://my-cluster.qdrant.io')
    expect(() => validateStartup()).not.toThrow()
  })
})
