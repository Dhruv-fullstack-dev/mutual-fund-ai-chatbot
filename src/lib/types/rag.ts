import type { SectionType } from './canonical'

export type QueryType = 'mutual_fund_query' | 'greeting' | 'follow_up' | 'out_of_domain'

export interface QueryClassification {
  type: QueryType
  confidence: number
  detected_fund_name: string | null
  detected_section_type: SectionType | null
  is_refusal: boolean
}

export interface ResolvedFund {
  canonical_name: string
  amc_name: string
  aliases: string[]
  match_confidence: number
}

export interface RetrievedChunk {
  chunk_id: string
  content: string
  fund_name: string
  amc_name: string
  category: string | null
  source_name: string
  source_url: string
  source_priority: number
  section_type: string
  section_name: string
  last_scraped_date: string
  vector_score: number
  bm25_score: number
  combined_score: number
}

export interface Citation {
  fund_name: string
  source_name: string
  source_url: string
  section_name: string
  last_scraped_date: string
}

export interface RetrievalStats {
  vector_results: number
  bm25_results: number
  merged_results: number
  reranked_results: number
}

export interface RagContext {
  query: string
  query_type: QueryType
  resolved_fund: ResolvedFund | null
  chunks: RetrievedChunk[]
  citations: Citation[]
  confidence_score: number
  insufficient_context: boolean
  retrieval_stats: RetrievalStats
}

export interface RagPipelineOptions {
  max_retrieve: number
  max_context_chunks: number
  confidence_threshold: number
  vector_weight: number
  bm25_weight: number
}

export const DEFAULT_RAG_OPTIONS: RagPipelineOptions = {
  max_retrieve: 20,
  max_context_chunks: 5,
  confidence_threshold: 0.3,
  vector_weight: 0.7,
  bm25_weight: 0.3,
}
