import { describe, it, expect } from 'vitest'
import { buildPrompt, SYSTEM_INSTRUCTIONS } from '@/lib/generation/prompt-builder'
import type { RagContext } from '@/lib/types/rag'

function makeContext(overrides: Partial<RagContext> = {}): RagContext {
  return {
    query: 'What is the expense ratio of SBI Bluechip Fund?',
    query_type: 'mutual_fund_query',
    resolved_fund: null,
    chunks: [
      {
        chunk_id: 'aaa'.padEnd(64, '0'),
        content: 'Expense Ratio: 1.05%. Exit Load: 1% within 1 year.',
        fund_name: 'SBI Bluechip Fund',
        amc_name: 'SBI Funds Management',
        category: 'Equity > Large Cap',
        source_name: 'value_research',
        source_url: 'https://valueresearchonline.com/funds/1/',
        source_priority: 1,
        section_type: 'risk_information',
        section_name: 'Risk & Costs',
        last_scraped_date: '2024-01-15T10:00:00.000Z',
        vector_score: 0.9,
        bm25_score: 0.8,
        combined_score: 0.87,
      },
    ],
    citations: [],
    confidence_score: 0.87,
    insufficient_context: false,
    retrieval_stats: { vector_results: 1, bm25_results: 1, merged_results: 1, reranked_results: 1 },
    ...overrides,
  }
}

describe('buildPrompt — content', () => {
  it('includes the user query', () => {
    const prompt = buildPrompt(makeContext(), 'short')
    expect(prompt).toContain('What is the expense ratio of SBI Bluechip Fund?')
  })

  it('includes the system instructions', () => {
    const prompt = buildPrompt(makeContext(), 'short')
    expect(prompt).toContain(SYSTEM_INSTRUCTIONS)
  })

  it('includes chunk content', () => {
    const prompt = buildPrompt(makeContext(), 'short')
    expect(prompt).toContain('Expense Ratio: 1.05%')
  })

  it('labels each chunk with its index, section_type, and source_name', () => {
    const prompt = buildPrompt(makeContext(), 'short')
    expect(prompt).toContain('[CHUNK 1 | risk_information | value_research]')
  })

  it('numbers multiple chunks sequentially', () => {
    const ctx = makeContext({
      chunks: [
        { ...makeContext().chunks[0], section_type: 'returns', chunk_id: 'bbb'.padEnd(64, '0') },
        { ...makeContext().chunks[0], section_type: 'holdings', chunk_id: 'ccc'.padEnd(64, '0') },
      ],
    })
    const prompt = buildPrompt(ctx, 'short')
    expect(prompt).toContain('[CHUNK 1 |')
    expect(prompt).toContain('[CHUNK 2 |')
  })

  it('shows "(no context available)" when chunks are empty', () => {
    const ctx = makeContext({ chunks: [] })
    const prompt = buildPrompt(ctx, 'short')
    expect(prompt).toContain('(no context available)')
  })

  it('has CONTEXT START and END markers', () => {
    const prompt = buildPrompt(makeContext(), 'short')
    expect(prompt).toContain('--- CONTEXT START ---')
    expect(prompt).toContain('--- CONTEXT END ---')
  })
})

describe('buildPrompt — answer mode', () => {
  it('short mode contains concise instruction', () => {
    const prompt = buildPrompt(makeContext(), 'short')
    expect(prompt.toLowerCase()).toMatch(/1.{0,5}3 sentences|concise/)
  })

  it('detailed mode contains comprehensive instruction', () => {
    const prompt = buildPrompt(makeContext(), 'detailed')
    expect(prompt.toLowerCase()).toMatch(/thorough|comprehensive/)
  })

  it('short and detailed prompts differ', () => {
    const ctx = makeContext()
    expect(buildPrompt(ctx, 'short')).not.toBe(buildPrompt(ctx, 'detailed'))
  })
})

describe('buildPrompt — multiple sources', () => {
  it('includes all chunks when multiple are present', () => {
    const ctx = makeContext({
      chunks: [
        { ...makeContext().chunks[0], content: 'First chunk content', source_name: 'value_research', chunk_id: 'aaa'.padEnd(64, '0') },
        { ...makeContext().chunks[0], content: 'Second chunk content', source_name: 'morningstar', chunk_id: 'bbb'.padEnd(64, '0') },
      ],
    })
    const prompt = buildPrompt(ctx, 'short')
    expect(prompt).toContain('First chunk content')
    expect(prompt).toContain('Second chunk content')
    expect(prompt).toContain('value_research')
    expect(prompt).toContain('morningstar')
  })
})
