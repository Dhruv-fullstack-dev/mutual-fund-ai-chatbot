import type { SectionType, SourceName } from './canonical'

export const EMBEDDING_MODEL = 'gemini-embedding-001'
export const EMBEDDING_DIMENSIONS = 3072
export const QDRANT_COLLECTION = 'mutual_funds'

// Cost estimate for gemini-embedding-001: ~$0.00004 per 1K characters
export const COST_PER_1K_CHARS = 0.00004

export interface FundChunk {
  chunk_id: string
  fund_name: string
  amc_name: string
  category: string | null
  source_name: SourceName
  source_url: string
  source_priority: number
  section_type: SectionType
  section_heading: string
  scrape_date: string
  content: string
  structured_data: Record<string, unknown>
  char_count: number
  token_estimate: number
}

export interface EmbeddedChunk {
  chunk: FundChunk
  vector: number[]
  model: string
  embedded_at: string
}

export interface QdrantPointPayload {
  fund_name: string
  amc_name: string
  category: string | null
  source_name: string
  source_url: string
  source_priority: number
  section_type: string
  section_name: string      // human-readable section label (= section_heading)
  section_heading: string
  scrape_date: string
  last_scraped_date: string // alias of scrape_date — matches canonical record field name
  char_count: number
  content: string
  structured_data: Record<string, unknown>
}

export interface SearchOptions {
  limit?: number
  scoreThreshold?: number
  filter?: {
    fund_name?: string
    amc_name?: string
    source_name?: SourceName
    section_type?: SectionType
    category?: string
  }
}

export interface SearchResult {
  chunk_id: string
  score: number
  payload: QdrantPointPayload
}

export interface PipelineStats {
  total: number
  embedded: number
  skipped: number
  failed: number
  total_chars: number
  estimated_cost_usd: number
  duration_ms: number
}

export interface EmbeddingServiceStats {
  total_chars: number
  total_requests: number
  estimated_cost_usd: number
}

export interface CollectionInfo {
  name: string
  vectors_count: number
  points_count: number
  status: string
}

export interface BatchOptions {
  batch_size: number
  skip_existing: boolean
  dry_run: boolean
  on_progress?: (stats: Partial<PipelineStats>) => void
}
