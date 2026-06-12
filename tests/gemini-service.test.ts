import { describe, it, expect, vi, beforeEach } from 'vitest'

vi.mock('@google/generative-ai', () => {
  const mockGenerateContent = vi.fn()
  const mockGetGenerativeModel = vi.fn().mockReturnValue({ generateContent: mockGenerateContent })
  const MockGoogleGenerativeAI = vi.fn().mockImplementation(() => ({
    getGenerativeModel: mockGetGenerativeModel,
  }))
  return {
    GoogleGenerativeAI: MockGoogleGenerativeAI,
    _mockGenerateContent: mockGenerateContent,
  }
})

import { GeminiService } from '@/lib/generation/gemini-service'
import * as genAiModule from '@google/generative-ai'

const mockGenerateContent = (genAiModule as unknown as { _mockGenerateContent: ReturnType<typeof vi.fn> })._mockGenerateContent

function makeResponse(text: string, promptTokens = 100, completionTokens = 50) {
  return {
    response: {
      text: () => text,
      usageMetadata: {
        promptTokenCount: promptTokens,
        candidatesTokenCount: completionTokens,
        totalTokenCount: promptTokens + completionTokens,
      },
    },
  }
}

beforeEach(() => {
  vi.clearAllMocks()
  mockGenerateContent.mockResolvedValue(makeResponse('The expense ratio is 1.05%.'))
})

describe('GeminiService — constructor', () => {
  it('uses the default model when none specified', () => {
    const svc = new GeminiService('test-key')
    expect(svc.getModelName()).toBe('gemini-2.5-flash')
  })

  it('uses a custom model when specified', () => {
    const svc = new GeminiService('test-key', { model: 'gemini-1.5-flash' })
    expect(svc.getModelName()).toBe('gemini-1.5-flash')
  })
})

describe('GeminiService — generate', () => {
  it('returns the text from the response', async () => {
    const svc = new GeminiService('test-key')
    const result = await svc.generate('What is the expense ratio?')
    expect(result.text).toBe('The expense ratio is 1.05%.')
  })

  it('passes the prompt to the model', async () => {
    const svc = new GeminiService('test-key')
    await svc.generate('Tell me about SBI Bluechip Fund')
    expect(mockGenerateContent).toHaveBeenCalledWith('Tell me about SBI Bluechip Fund')
  })

  it('returns token usage from response metadata', async () => {
    const svc = new GeminiService('test-key')
    const result = await svc.generate('Any prompt')
    expect(result.usage.prompt_tokens).toBe(100)
    expect(result.usage.completion_tokens).toBe(50)
    expect(result.usage.total_tokens).toBe(150)
  })

  it('handles missing usageMetadata gracefully (zeroes)', async () => {
    mockGenerateContent.mockResolvedValueOnce({
      response: {
        text: () => 'answer',
        usageMetadata: undefined,
      },
    })
    const svc = new GeminiService('test-key')
    const result = await svc.generate('prompt')
    expect(result.usage.prompt_tokens).toBe(0)
    expect(result.usage.completion_tokens).toBe(0)
    expect(result.usage.total_tokens).toBe(0)
  })
})

describe('GeminiService — retry logic', () => {
  it('retries on 429 rate limit error', async () => {
    mockGenerateContent
      .mockRejectedValueOnce(new Error('429 rate limit exceeded'))
      .mockResolvedValueOnce(makeResponse('Retry succeeded'))

    const svc = new GeminiService('test-key', { retries: 2, retryDelayMs: 1 })
    const result = await svc.generate('prompt')
    expect(result.text).toBe('Retry succeeded')
    expect(mockGenerateContent).toHaveBeenCalledTimes(2)
  })

  it('retries on 503 unavailable error', async () => {
    mockGenerateContent
      .mockRejectedValueOnce(new Error('503 Service Unavailable'))
      .mockResolvedValueOnce(makeResponse('OK'))

    const svc = new GeminiService('test-key', { retries: 2, retryDelayMs: 1 })
    await svc.generate('prompt')
    expect(mockGenerateContent).toHaveBeenCalledTimes(2)
  })

  it('throws after exhausting retries', async () => {
    mockGenerateContent.mockRejectedValue(new Error('429 rate limit'))

    const svc = new GeminiService('test-key', { retries: 2, retryDelayMs: 1 })
    await expect(svc.generate('prompt')).rejects.toThrow('429')
    expect(mockGenerateContent).toHaveBeenCalledTimes(3) // initial + 2 retries
  })

  it('does not retry on non-retryable error', async () => {
    mockGenerateContent.mockRejectedValue(new Error('invalid API key'))

    const svc = new GeminiService('test-key', { retries: 3, retryDelayMs: 1 })
    await expect(svc.generate('prompt')).rejects.toThrow('invalid API key')
    expect(mockGenerateContent).toHaveBeenCalledTimes(1)
  })

  it('throws a timeout error when the API hangs beyond timeoutMs', async () => {
    // Make generateContent hang indefinitely
    mockGenerateContent.mockImplementationOnce(() => new Promise(() => {}))

    const svc = new GeminiService('test-key', { timeoutMs: 50, retries: 0 })
    await expect(svc.generate('prompt')).rejects.toThrow(/timeout/)
    expect(mockGenerateContent).toHaveBeenCalledTimes(1)
  })

  it('retries on ECONNRESET network error', async () => {
    mockGenerateContent
      .mockRejectedValueOnce(new Error('ECONNRESET: connection reset by peer'))
      .mockResolvedValueOnce(makeResponse('Recovered after network error'))

    const svc = new GeminiService('test-key', { retries: 2, retryDelayMs: 1 })
    const result = await svc.generate('prompt')
    expect(result.text).toBe('Recovered after network error')
    expect(mockGenerateContent).toHaveBeenCalledTimes(2)
  })
})

describe('GeminiService — token tracking', () => {
  it('accumulates usage across multiple calls', async () => {
    const svc = new GeminiService('test-key')
    await svc.generate('first prompt')   // +100 prompt, +50 completion
    await svc.generate('second prompt')  // +100 prompt, +50 completion
    const usage = svc.getTotalUsage()
    expect(usage.prompt_tokens).toBe(200)
    expect(usage.completion_tokens).toBe(100)
    expect(usage.total_tokens).toBe(300)
  })

  it('getTotalUsage returns a copy, not a reference', async () => {
    const svc = new GeminiService('test-key')
    await svc.generate('prompt')
    const snap1 = svc.getTotalUsage()
    await svc.generate('prompt')
    const snap2 = svc.getTotalUsage()
    expect(snap1.total_tokens).toBe(150)
    expect(snap2.total_tokens).toBe(300)
  })

  it('resetUsage zeroes all counts', async () => {
    const svc = new GeminiService('test-key')
    await svc.generate('prompt')
    svc.resetUsage()
    const usage = svc.getTotalUsage()
    expect(usage.prompt_tokens).toBe(0)
    expect(usage.completion_tokens).toBe(0)
    expect(usage.total_tokens).toBe(0)
  })

  it('starts with zero usage', () => {
    const svc = new GeminiService('test-key')
    const usage = svc.getTotalUsage()
    expect(usage.prompt_tokens).toBe(0)
    expect(usage.completion_tokens).toBe(0)
    expect(usage.total_tokens).toBe(0)
  })
})
