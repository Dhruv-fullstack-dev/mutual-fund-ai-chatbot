import type {
  Citation,
  QueryType,
  RagContext,
  RagPipelineOptions,
  ResolvedFund,
  RetrievalStats,
  RetrievedChunk,
} from '../types/rag'
import { DEFAULT_RAG_OPTIONS } from '../types/rag'
import { logger } from '../logger'

export class ContextBuilder {
  private readonly options: RagPipelineOptions

  constructor(options: Partial<RagPipelineOptions> = {}) {
    this.options = { ...DEFAULT_RAG_OPTIONS, ...options }
  }

  build(params: {
    query: string
    queryType: QueryType
    resolvedFund: ResolvedFund | null
    chunks: RetrievedChunk[]
    retrievalStats: RetrievalStats
  }): RagContext {
    const { query, queryType, resolvedFund, chunks, retrievalStats } = params
    const { confidence_threshold } = this.options

    // Confidence score: mean combined_score of all reranked chunks
    const confidenceScore = chunks.length > 0
      ? chunks.reduce((sum, c) => sum + c.combined_score, 0) / chunks.length
      : 0

    const insufficientContext = confidenceScore < confidence_threshold

    logger.debug('ContextBuilder: building context', {
      chunks: chunks.length,
      confidence: confidenceScore.toFixed(4),
      insufficient: insufficientContext,
      threshold: confidence_threshold,
    })

    // When confidence is insufficient, return empty chunks/citations to prevent
    // the LLM layer from hallucinating answers from weak retrieval.
    if (insufficientContext) {
      return {
        query,
        query_type: queryType,
        resolved_fund: resolvedFund,
        chunks: [],
        citations: [],
        confidence_score: confidenceScore,
        insufficient_context: true,
        retrieval_stats: retrievalStats,
      }
    }

    // Build deduplicated citations sorted by source_priority
    const citations = this.buildCitations(chunks)

    return {
      query,
      query_type: queryType,
      resolved_fund: resolvedFund,
      chunks,
      citations,
      confidence_score: confidenceScore,
      insufficient_context: false,
      retrieval_stats: retrievalStats,
    }
  }

  private buildCitations(chunks: RetrievedChunk[]): Citation[] {
    const seen = new Set<string>()
    const citations: Citation[] = []

    // Sort chunks by source_priority before deduplication so higher-priority
    // sources appear first in the citation list.
    const sorted = [...chunks].sort((a, b) => a.source_priority - b.source_priority)

    for (const chunk of sorted) {
      // Deduplicate by (source_url, section_name) — each section per source cited once
      const key = `${chunk.source_url}::${chunk.section_name}`
      if (seen.has(key)) continue
      seen.add(key)
      citations.push({
        fund_name: chunk.fund_name,
        source_name: chunk.source_name,
        source_url: chunk.source_url,
        section_name: chunk.section_name,
        last_scraped_date: chunk.last_scraped_date,
      })
    }

    return citations
  }
}
