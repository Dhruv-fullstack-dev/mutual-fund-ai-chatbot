import type { RetrievedChunk, RagPipelineOptions } from '../types/rag'
import { DEFAULT_RAG_OPTIONS } from '../types/rag'
import { tokenize } from './bm25'
import { logger } from '../logger'

// Source priority bonus — value_research is higher quality
const SOURCE_PRIORITY_BONUS: Record<number, number> = {
  1: 0.05,  // value_research
  2: 0.02,  // morningstar
}

// Section type affinity: which query terms indicate interest in which section
const SECTION_AFFINITY: Record<string, string[]> = {
  fund_objective: ['objective', 'goal', 'aim', 'purpose', 'invest', 'strategy'],
  returns: ['return', 'cagr', 'performance', 'gain', 'growth', '1yr', '3yr', '5yr', 'annuali'],
  holdings: ['holding', 'stock', 'company', 'portfolio', 'composition', 'sector', 'top'],
  risk_information: ['risk', 'expense', 'ratio', 'cost', 'load', 'volatile', 'volatility', 'charge'],
  fund_details: ['manager', 'aum', 'size', 'launch', 'inception', 'benchmark', 'category', 'nfo'],
  asset_allocation: ['equity', 'debt', 'allocation', 'mix', 'cash', 'hybrid'],
  tax_information: ['tax', 'elss', '80c', 'gain', 'ltcg', 'stcg', 'saving'],
  faq: ['faq', 'question', 'minimum', 'sip', 'start', 'redeem', 'withdraw', 'process'],
  fund_overview: ['overview', 'about', 'description', 'what', 'general', 'intro'],
}

function sectionAffinityBonus(queryTokens: Set<string>, sectionType: string): number {
  const terms = SECTION_AFFINITY[sectionType] ?? []
  const hits = terms.filter(t => queryTokens.has(t)).length
  return Math.min(0.08, hits * 0.03)
}

function contentOverlapBonus(queryTokens: Set<string>, content: string): number {
  const contentTokens = new Set(tokenize(content))
  let overlap = 0
  for (const t of queryTokens) if (contentTokens.has(t)) overlap++
  return Math.min(0.1, overlap * 0.02)
}

export class Reranker {
  private readonly options: RagPipelineOptions

  constructor(options: Partial<RagPipelineOptions> = {}) {
    this.options = { ...DEFAULT_RAG_OPTIONS, ...options }
  }

  /**
   * Re-rank retrieved chunks and return the top N.
   * Adjusts combined_score using source priority, section affinity, and content overlap.
   */
  rerank(chunks: RetrievedChunk[], query: string): RetrievedChunk[] {
    const { max_context_chunks } = this.options

    if (chunks.length === 0) return []

    const queryTokens = new Set(tokenize(query))

    const scored = chunks.map(chunk => {
      const priorityBonus = SOURCE_PRIORITY_BONUS[chunk.source_priority] ?? 0
      const affinityBonus = sectionAffinityBonus(queryTokens, chunk.section_type)
      const overlapBonus = contentOverlapBonus(queryTokens, chunk.content)

      const rerankScore = Math.max(0, Math.min(1, chunk.combined_score + priorityBonus + affinityBonus + overlapBonus))

      return { ...chunk, combined_score: rerankScore }
    })

    const ranked = scored.sort((a, b) => {
      const diff = b.combined_score - a.combined_score
      if (Math.abs(diff) > 1e-6) return diff
      return a.source_priority - b.source_priority
    })

    const top = ranked.slice(0, max_context_chunks)

    logger.debug('Reranker: re-ranked results', {
      input: chunks.length,
      output: top.length,
      top_score: top[0]?.combined_score.toFixed(4),
    })

    return top
  }
}
