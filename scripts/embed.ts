import { EmbeddingService } from '../src/lib/embeddings/embedding-service'
import { QdrantService } from '../src/lib/embeddings/qdrant-service'
import { BatchProcessor } from '../src/lib/embeddings/batch-processor'
import { logger } from '../src/lib/logger'

const QDRANT_URL = process.env.QDRANT_URL ?? 'http://localhost:6333'
const QDRANT_API_KEY = process.env.QDRANT_API_KEY
const GOOGLE_AI_API_KEY = process.env.GOOGLE_AI_API_KEY ?? process.env.GEMINI_API_KEY ?? ''
const DATA_DIR = process.env.DATA_DIR ?? './data'

const args = process.argv.slice(2)
const DRY_RUN = args.includes('--dry-run')
const FORCE = args.includes('--force')

if (!GOOGLE_AI_API_KEY && !DRY_RUN) {
  logger.error('GOOGLE_AI_API_KEY or GEMINI_API_KEY environment variable is required')
  process.exit(1)
}

const embedder = new EmbeddingService(GOOGLE_AI_API_KEY || 'placeholder')
const qdrant = new QdrantService(QDRANT_URL, { apiKey: QDRANT_API_KEY })
const processor = new BatchProcessor(embedder, qdrant, {
  batch_size: 50,
  skip_existing: !FORCE,
  dry_run: DRY_RUN,
  on_progress: stats => {
    const pct = stats.total ? Math.round(((stats.embedded ?? 0) + (stats.skipped ?? 0) + (stats.failed ?? 0)) / stats.total * 100) : 0
    process.stdout.write(`\rProgress: ${pct}% | embedded=${stats.embedded ?? 0} skipped=${stats.skipped ?? 0} failed=${stats.failed ?? 0}  `)
  },
})

async function main(): Promise<void> {
  logger.info('Starting embed pipeline', {
    qdrant_url: QDRANT_URL,
    data_dir: DATA_DIR,
    dry_run: DRY_RUN,
    force: FORCE,
  })

  const stats = await processor.processFromDisk(DATA_DIR)

  process.stdout.write('\n')
  logger.info('Embed pipeline finished', {
    ...stats,
    cost_usd: stats.estimated_cost_usd.toFixed(6),
    duration_s: (stats.duration_ms / 1000).toFixed(1),
  })

  if (stats.failed > 0) {
    process.exit(1)
  }
}

main().catch(err => {
  logger.error('Embed pipeline failed', { error: String(err) })
  process.exit(1)
})
