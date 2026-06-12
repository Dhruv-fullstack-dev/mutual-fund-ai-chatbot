import { describe, it, expect } from 'vitest'
import { parseResponse } from '@/lib/generation/response-parser'

describe('parseResponse — normal answers', () => {
  it('returns trimmed answer text', () => {
    const { answer } = parseResponse('  The expense ratio is 1.05%.  ')
    expect(answer).toBe('The expense ratio is 1.05%.')
  })

  it('has_insufficient_signal is false for normal answers', () => {
    const { has_insufficient_signal } = parseResponse('SBI Bluechip Fund has an expense ratio of 1.05%.')
    expect(has_insufficient_signal).toBe(false)
  })

  it('preserves multi-line answers', () => {
    const text = 'Line one.\nLine two.'
    const { answer } = parseResponse(text)
    expect(answer).toContain('Line one.')
    expect(answer).toContain('Line two.')
  })
})

describe('parseResponse — insufficient context signals', () => {
  it.each([
    "I don't have enough information in my sources to answer this accurately.",
    "I don't have enough information to answer.",
    "There is not enough information in the context.",
    "The context does not contain this information.",
    "The provided information doesn't include this data.",
    "Based on the provided context, I cannot answer this.",
    "I cannot find this information.",
    "No information about this in the sources.",
  ])('detects "%s" as insufficient', (text) => {
    const { has_insufficient_signal } = parseResponse(text)
    expect(has_insufficient_signal).toBe(true)
  })

  it('returns the original text even when insufficient signal detected', () => {
    const text = "I don't have enough information in my sources to answer this accurately."
    const { answer } = parseResponse(text)
    expect(answer).toBe(text)
  })
})

describe('parseResponse — edge cases', () => {
  it('empty string is treated as insufficient context (e.g. safety filter blocked response)', () => {
    const { answer, has_insufficient_signal } = parseResponse('')
    expect(answer).toBe('')
    expect(has_insufficient_signal).toBe(true)
  })

  it('whitespace-only string is treated as insufficient context', () => {
    const { answer, has_insufficient_signal } = parseResponse('   \n   ')
    expect(answer).toBe('')
    expect(has_insufficient_signal).toBe(true)
  })

  it('does not false-positive on partial signal matches', () => {
    // "enough" alone in a financial context should not trigger
    const { has_insufficient_signal } = parseResponse('The fund has enough AUM to be considered stable.')
    expect(has_insufficient_signal).toBe(false)
  })
})
