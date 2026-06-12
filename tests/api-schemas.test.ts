import { describe, it, expect } from 'vitest'
import { ChatRequestSchema } from '@/lib/api/schemas'

describe('ChatRequestSchema — valid inputs', () => {
  it('accepts a valid query with default mode', () => {
    const result = ChatRequestSchema.parse({ query: 'What is the NAV?' })
    expect(result.query).toBe('What is the NAV?')
    expect(result.response_mode).toBe('short')
  })

  it('accepts short response_mode', () => {
    const result = ChatRequestSchema.parse({ query: 'Tell me about SBI Bluechip', response_mode: 'short' })
    expect(result.response_mode).toBe('short')
  })

  it('accepts detailed response_mode', () => {
    const result = ChatRequestSchema.parse({ query: 'Tell me about SBI Bluechip', response_mode: 'detailed' })
    expect(result.response_mode).toBe('detailed')
  })

  it('accepts a 1000-character query', () => {
    const long = 'a'.repeat(1000)
    const result = ChatRequestSchema.parse({ query: long })
    expect(result.query).toHaveLength(1000)
  })

  it('defaults response_mode to short when omitted', () => {
    const result = ChatRequestSchema.safeParse({ query: 'hello' })
    expect(result.success).toBe(true)
    if (result.success) expect(result.data.response_mode).toBe('short')
  })

  it('trims leading and trailing whitespace from query', () => {
    const result = ChatRequestSchema.parse({ query: '  What is the NAV?  ' })
    expect(result.query).toBe('What is the NAV?')
  })
})

describe('ChatRequestSchema — invalid inputs', () => {
  it('rejects missing query', () => {
    const result = ChatRequestSchema.safeParse({ response_mode: 'short' })
    expect(result.success).toBe(false)
  })

  it('rejects empty query string', () => {
    const result = ChatRequestSchema.safeParse({ query: '' })
    expect(result.success).toBe(false)
    if (!result.success) {
      const messages = result.error.errors.map(e => e.message)
      expect(messages.some(m => m.toLowerCase().includes('empty'))).toBe(true)
    }
  })

  it('rejects whitespace-only query', () => {
    const result = ChatRequestSchema.safeParse({ query: '   ' })
    expect(result.success).toBe(false)
  })

  it('rejects tab-only query', () => {
    const result = ChatRequestSchema.safeParse({ query: '\t\n  ' })
    expect(result.success).toBe(false)
  })

  it('rejects query exceeding 1000 characters', () => {
    const result = ChatRequestSchema.safeParse({ query: 'a'.repeat(1001) })
    expect(result.success).toBe(false)
    if (!result.success) {
      const messages = result.error.errors.map(e => e.message)
      expect(messages.some(m => m.toLowerCase().includes('1000'))).toBe(true)
    }
  })

  it('rejects invalid response_mode', () => {
    const result = ChatRequestSchema.safeParse({ query: 'test', response_mode: 'verbose' })
    expect(result.success).toBe(false)
  })

  it('rejects null query', () => {
    const result = ChatRequestSchema.safeParse({ query: null })
    expect(result.success).toBe(false)
  })

  it('rejects numeric query', () => {
    const result = ChatRequestSchema.safeParse({ query: 123 })
    expect(result.success).toBe(false)
  })

  it('rejects completely empty object', () => {
    const result = ChatRequestSchema.safeParse({})
    expect(result.success).toBe(false)
  })

  it('rejects non-object input', () => {
    const result = ChatRequestSchema.safeParse('just a string')
    expect(result.success).toBe(false)
  })
})

describe('ChatRequestSchema — error structure', () => {
  it('error contains path for invalid field', () => {
    const result = ChatRequestSchema.safeParse({ query: '', response_mode: 'short' })
    expect(result.success).toBe(false)
    if (!result.success) {
      expect(result.error.errors[0].path).toContain('query')
    }
  })

  it('error contains path for invalid response_mode', () => {
    const result = ChatRequestSchema.safeParse({ query: 'test', response_mode: 'fast' })
    expect(result.success).toBe(false)
    if (!result.success) {
      expect(result.error.errors[0].path).toContain('response_mode')
    }
  })
})
