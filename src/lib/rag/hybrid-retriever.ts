import type { SearchService } from '../embeddings/search-service'
import type { SearchOptions } from '../types/embedding'
import type { RetrievedChunk, RagPipelineOptions } from '../types/rag'
import { DEFAULT_RAG_OPTIONS } from '../types/rag'
import { BM25 } from './bm25'
import { logger } from '../logger'

export class HybridRetriever {
  private readonly search: SearchService
  private readonly options: RagPipelineOptions

  constructor(search: SearchService, options: Partial<RagPipelineOptions> = {}) {
    this.search = search
    this.options = { ...DEFAULT_RAG_OPTIONS, ...options }
  }

  async retrieve(query: string, fundFilter?: string): Promise<RetrievedChunk[]> {
    const { max_retrieve, vector_weight, bm25_weight } = this.options

    // 1. Vector retrieval via Qdrant
    const searchOptions: SearchOptions = {
      limit: max_retrieve,
      scoreThreshold: 0,
    }
    if (fundFilter) {
      searchOptions.filter = { fund_name: fundFilter }
    }

    logger.debug('HybridRetriever: vector search', { query, fund_filter: fundFilter ?? null, limit: max_retrieve })
    let vectorResults = await this.search.search(query, searchOptions)

    // If a fund filter was applied but returned nothing, retry without it.
    // Stored fund_name values may not exactly match canonical names (e.g. due to ISIN suffixes),
    // so vector similarity alone is the reliable fallback.
    if (vectorResults.length === 0 && fundFilter) {
      logger.debug('HybridRetriever: fund filter returned 0 results, retrying without filter')
      vectorResults = await this.search.search(query, { limit: max_retrieve, scoreThreshold: 0 })
    }

    if (vectorResults.length === 0) {
      logger.debug('HybridRetriever: no vector results')
      return []
    }

    // 2. BM25 scoring on the vector-retrieved corpus
    // BM25 re-scores within the retrieved candidate pool, providing keyword signal
    // alongside the semantic vector signal.
    const contents = vectorResults.map(r => r.payload.content)
    const bm25 = new BM25(contents)
    const rawBm25Scores = bm25.scoreAll(query)
    const normalizedBm25Scores = BM25.normalize(rawBm25Scores)

    // 3. Merge: weighted combination of vector score and BM25 score
    const chunks: RetrievedChunk[] = vectorResults.map((r, i) => {
      const vectorScore = r.score
      const bm25Score = normalizedBm25Scores[i]
      const combinedScore = vector_weight * vectorScore + bm25_weight * bm25Score

      return {
        chunk_id: r.chunk_id,
        content: r.payload.content,
        fund_name: r.payload.fund_name,
        amc_name: r.payload.amc_name,
        category: r.payload.category,
        source_name: r.payload.source_name,
        source_url: r.payload.source_url,
        source_priority: r.payload.source_priority,
        section_type: r.payload.section_type,
        section_name: r.payload.section_name,
        last_scraped_date: r.payload.last_scraped_date,
        vector_score: vectorScore,
        bm25_score: rawBm25Scores[i],
        combined_score: combinedScore,
      }
    })

    // 4. Sort by combined_score descending; break ties by source_priority (lower = higher priority)
    chunks.sort((a, b) => {
      const diff = b.combined_score - a.combined_score
      if (Math.abs(diff) > 1e-6) return diff
      return a.source_priority - b.source_priority
    })

    logger.debug('HybridRetriever: merged results', {
      vector: vectorResults.length,
      output: chunks.length,
      top_score: chunks[0]?.combined_score.toFixed(4),
    })

    return chunks
  }
}
