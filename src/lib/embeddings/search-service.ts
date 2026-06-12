import type { EmbeddingService } from './embedding-service'
import type { QdrantService } from './qdrant-service'
import type { SectionType } from '../types/canonical'
import type { SearchOptions, SearchResult } from '../types/embedding'
import { logger } from '../logger'

export class SearchService {
  private readonly embedder: EmbeddingService
  private readonly qdrant: QdrantService

  constructor(embedder: EmbeddingService, qdrant: QdrantService) {
    this.embedder = embedder
    this.qdrant = qdrant
  }

  async search(query: string, options: SearchOptions = {}): Promise<SearchResult[]> {
    logger.debug('Searching', { query, options })

    const queryVector = await this.embedder.embed(query)
    const results = await this.qdrant.search(queryVector, options)

    logger.debug('Search complete', { query, results: results.length })
    return results
  }

  async searchByFund(query: string, fundName: string, options: SearchOptions = {}): Promise<SearchResult[]> {
    return this.search(query, { ...options, filter: { ...options.filter, fund_name: fundName } })
  }

  async searchBySection(
    query: string,
    sectionType: SectionType,
    options: SearchOptions = {},
  ): Promise<SearchResult[]> {
    return this.search(query, {
      ...options,
      filter: { ...options.filter, section_type: sectionType },
    })
  }
}
