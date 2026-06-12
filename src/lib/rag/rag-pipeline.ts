import type { SearchService } from '../embeddings/search-service'
import type { RagContext, RagPipelineOptions, RetrievalStats } from '../types/rag'
import { DEFAULT_RAG_OPTIONS } from '../types/rag'
import { classifyQuery } from './query-classifier'
import { FundNameResolver } from './fund-name-resolver'
import { HybridRetriever } from './hybrid-retriever'
import { Reranker } from './reranker'
import { ContextBuilder } from './context-builder'
import { logger } from '../logger'

const EMPTY_STATS: RetrievalStats = {
  vector_results: 0,
  bm25_results: 0,
  merged_results: 0,
  reranked_results: 0,
}

export class RagPipeline {
  private readonly search: SearchService
  private readonly options: RagPipelineOptions
  private readonly resolver: FundNameResolver
  private readonly retriever: HybridRetriever
  private readonly reranker: Reranker
  private readonly builder: ContextBuilder

  constructor(search: SearchService, options: Partial<RagPipelineOptions> = {}) {
    this.search = search
    this.options = { ...DEFAULT_RAG_OPTIONS, ...options }
    this.resolver = new FundNameResolver()
    this.retriever = new HybridRetriever(search, this.options)
    this.reranker = new Reranker(this.options)
    this.builder = new ContextBuilder(this.options)
  }

  async run(query: string): Promise<RagContext> {
    logger.info('RagPipeline: processing query', { query })

    // Step 1: Classify
    const classification = classifyQuery(query)
    logger.debug('RagPipeline: classification', { type: classification.type, confidence: classification.confidence })

    // Out-of-domain → immediate refusal, no retrieval
    if (classification.is_refusal) {
      logger.info('RagPipeline: out-of-domain refusal', { type: classification.type })
      return {
        query,
        query_type: classification.type,
        resolved_fund: null,
        chunks: [],
        citations: [],
        confidence_score: 0,
        insufficient_context: true,
        retrieval_stats: EMPTY_STATS,
      }
    }

    // Greeting → no retrieval needed
    if (classification.type === 'greeting') {
      return {
        query,
        query_type: 'greeting',
        resolved_fund: null,
        chunks: [],
        citations: [],
        confidence_score: 1,
        insufficient_context: false,
        retrieval_stats: EMPTY_STATS,
      }
    }

    // Step 2: Resolve fund name (if detected)
    const resolvedFund = classification.detected_fund_name
      ? this.resolver.resolve(classification.detected_fund_name)
      : null

    if (resolvedFund) {
      logger.debug('RagPipeline: fund resolved', {
        input: classification.detected_fund_name,
        canonical: resolvedFund.canonical_name,
        confidence: resolvedFund.match_confidence,
      })
    }

    // Step 3: Hybrid retrieval
    const mergedChunks = await this.retriever.retrieve(query, resolvedFund?.canonical_name)

    // Step 4: Re-rank
    const rerankedChunks = this.reranker.rerank(mergedChunks, query)

    const retrievalStats: RetrievalStats = {
      vector_results: mergedChunks.length,
      bm25_results: mergedChunks.length,  // BM25 scored the same candidate pool
      merged_results: mergedChunks.length,
      reranked_results: rerankedChunks.length,
    }

    // Step 5: Build context
    const context = this.builder.build({
      query,
      queryType: classification.type,
      resolvedFund,
      chunks: rerankedChunks,
      retrievalStats,
    })

    logger.info('RagPipeline: context built', {
      confidence: context.confidence_score.toFixed(4),
      insufficient: context.insufficient_context,
      chunks: context.chunks.length,
      citations: context.citations.length,
    })

    return context
  }
}
