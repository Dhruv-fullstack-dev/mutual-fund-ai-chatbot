import fs from 'fs/promises'
import path from 'path'
import type { SectionDocument } from '../types/canonical'
import type { FundChunk, BatchOptions, PipelineStats } from '../types/embedding'
import { chunkSectionDocuments, validateChunk } from './chunker'
import type { EmbeddingService } from './embedding-service'
import type { QdrantService } from './qdrant-service'
import { logger } from '../logger'

const DEFAULT_OPTIONS: BatchOptions = {
  batch_size: 50,
  skip_existing: true,
  dry_run: false,
}

export class BatchProcessor {
  private readonly embedder: EmbeddingService
  private readonly qdrant: QdrantService
  private readonly options: BatchOptions

  constructor(
    embedder: EmbeddingService,
    qdrant: QdrantService,
    options: Partial<BatchOptions> = {},
  ) {
    this.embedder = embedder
    this.qdrant = qdrant
    this.options = { ...DEFAULT_OPTIONS, ...options }
  }

  async processChunks(chunks: FundChunk[]): Promise<PipelineStats> {
    const start = Date.now()
    const stats: PipelineStats = {
      total: chunks.length,
      embedded: 0,
      skipped: 0,
      failed: 0,
      total_chars: 0,
      estimated_cost_usd: 0,
      duration_ms: 0,
    }

    if (this.options.dry_run) {
      logger.info('Dry run — skipping embedding and upsert', { total: chunks.length })
      stats.duration_ms = Date.now() - start
      return stats
    }

    // Snapshot stats before this run so we can compute the delta at the end
    const statsBefore = this.embedder.getStats()

    await this.qdrant.ensureCollection()

    // Determine which chunks already exist in Qdrant
    let toProcess = chunks
    if (this.options.skip_existing) {
      const ids = chunks.map(c => c.chunk_id)
      const existing = await this.qdrant.getExistingIds(ids)
      const skipped = chunks.filter(c => existing.has(c.chunk_id))
      toProcess = chunks.filter(c => !existing.has(c.chunk_id))

      stats.skipped = skipped.length
      if (skipped.length > 0) {
        logger.info('Skipping already-indexed chunks', {
          skipped: skipped.length,
          remaining: toProcess.length,
        })
      }
    }

    // Validate chunks
    const validChunks: FundChunk[] = []
    for (const chunk of toProcess) {
      const errors = validateChunk(chunk)
      if (errors.length > 0) {
        logger.warn('Invalid chunk — skipping', { chunk_id: chunk.chunk_id, errors })
        stats.failed++
      } else {
        validChunks.push(chunk)
      }
    }

    // Process in batches
    const batches = splitIntoBatches(validChunks, this.options.batch_size)
    logger.info('Starting batch embedding', {
      total: validChunks.length,
      batches: batches.length,
      batch_size: this.options.batch_size,
    })

    for (let i = 0; i < batches.length; i++) {
      const batch = batches[i]
      logger.info('Processing batch', { batch: i + 1, of: batches.length, size: batch.length })

      const batchVectors: number[][] = []
      const successChunks: FundChunk[] = []

      for (const chunk of batch) {
        try {
          const vector = await this.embedder.embed(chunk.content)
          batchVectors.push(vector)
          successChunks.push(chunk)
          stats.total_chars += chunk.char_count
        } catch (err) {
          logger.error('Failed to embed chunk', {
            chunk_id: chunk.chunk_id,
            fund: chunk.fund_name,
            section: chunk.section_type,
            error: err instanceof Error ? err.message : String(err),
          })
          stats.failed++
        }
      }

      if (successChunks.length > 0) {
        try {
          await this.qdrant.upsertPoints(successChunks, batchVectors)
          stats.embedded += successChunks.length
        } catch (err) {
          logger.error('Qdrant upsert failed for batch', {
            batch: i + 1,
            error: err instanceof Error ? err.message : String(err),
          })
          stats.failed += successChunks.length
        }
      }

      this.options.on_progress?.({ ...stats })
    }

    // Use delta against the snapshot to get cost for THIS run only
    const statsAfter = this.embedder.getStats()
    stats.estimated_cost_usd = statsAfter.estimated_cost_usd - statsBefore.estimated_cost_usd
    stats.duration_ms = Date.now() - start

    logger.info('Batch processing complete', {
      ...stats,
      cost_usd: stats.estimated_cost_usd.toFixed(6),
    })

    return stats
  }

  async processFromDisk(dataDir?: string): Promise<PipelineStats> {
    const base = dataDir ?? process.env.DATA_DIR ?? './data'
    const metadataRoot = path.join(base, 'processed', 'metadata')

    let fundSlugs: string[]
    try {
      const entries = await fs.readdir(metadataRoot, { withFileTypes: true })
      fundSlugs = entries.filter(e => e.isDirectory()).map(e => e.name)
    } catch {
      logger.warn('No processed metadata found', { path: metadataRoot })
      return {
        total: 0, embedded: 0, skipped: 0, failed: 0,
        total_chars: 0, estimated_cost_usd: 0, duration_ms: 0,
      }
    }

    logger.info('Loading processed sections from disk', {
      path: metadataRoot,
      funds: fundSlugs.length,
    })

    const sections: SectionDocument[] = []
    for (const slug of fundSlugs) {
      const slugDir = path.join(metadataRoot, slug)
      const files = await fs.readdir(slugDir)
      for (const file of files) {
        if (!file.endsWith('.json')) continue
        try {
          const raw = await fs.readFile(path.join(slugDir, file), 'utf8')
          const meta = JSON.parse(raw) as Omit<SectionDocument, 'content_markdown'>

          // Load the corresponding markdown file
          const mdPath = path.join(base, 'processed', 'markdown', slug, file.replace('.json', '.md'))
          let content_markdown = ''
          try {
            content_markdown = await fs.readFile(mdPath, 'utf8')
          } catch {
            logger.warn('Markdown file missing', { path: mdPath })
          }

          sections.push({ ...meta, content_markdown } as SectionDocument)
        } catch (err) {
          logger.warn('Failed to load section metadata', {
            file: path.join(slug, file),
            error: err instanceof Error ? err.message : String(err),
          })
        }
      }
    }

    logger.info('Loaded sections', { count: sections.length })
    const chunks = chunkSectionDocuments(sections)
    return this.processChunks(chunks)
  }
}

function splitIntoBatches<T>(items: T[], batchSize: number): T[][] {
  const batches: T[][] = []
  for (let i = 0; i < items.length; i += batchSize) {
    batches.push(items.slice(i, i + batchSize))
  }
  return batches
}
