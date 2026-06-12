import { EmbeddingService } from '../embeddings/embedding-service'
import { QdrantService } from '../embeddings/qdrant-service'
import { SearchService } from '../embeddings/search-service'
import { RagPipeline } from '../rag/rag-pipeline'
import { AnswerPipeline } from '../generation/answer-pipeline'
import { RateLimiter } from './rate-limiter'

let _qdrant: QdrantService | null = null
let _rag: RagPipeline | null = null
let _answer: AnswerPipeline | null = null

export const chatRateLimiter = new RateLimiter({ windowMs: 60_000, maxRequests: 30 })

export function getQdrantService(): QdrantService {
  if (!_qdrant) {
    const url = process.env.QDRANT_URL ?? 'http://localhost:6333'
    const apiKey = process.env.QDRANT_API_KEY
    _qdrant = new QdrantService(url, apiKey ? { apiKey } : {})
  }
  return _qdrant
}

export function getRagPipeline(): RagPipeline {
  if (!_rag) {
    const apiKey = requireEnv('GEMINI_API_KEY')
    const qdrant = getQdrantService()
    const embedder = new EmbeddingService(apiKey)
    const search = new SearchService(embedder, qdrant)
    _rag = new RagPipeline(search)
  }
  return _rag
}

export function getAnswerPipeline(): AnswerPipeline {
  if (!_answer) {
    const apiKey = requireEnv('GEMINI_API_KEY')
    _answer = new AnswerPipeline(apiKey)
  }
  return _answer
}

function requireEnv(name: string): string {
  const value = process.env[name]
  if (!value) throw new Error(`Missing required environment variable: ${name}`)
  return value
}
