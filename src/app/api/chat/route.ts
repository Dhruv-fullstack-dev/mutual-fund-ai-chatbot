import { ZodError } from 'zod'
import { ChatRequestSchema } from '@/lib/api/schemas'
import { apiError, jsonResponse } from '@/lib/api/errors'
import { getRagPipeline, getAnswerPipeline, chatRateLimiter } from '@/lib/api/services'
import { ragCircuit, answerCircuit } from '@/lib/api/circuits'
import { logger } from '@/lib/logger'
import { metricsCollector } from '@/lib/observability/metrics'
import { generateTraceId, maskIp } from '@/lib/observability/trace'
import { costTracker } from '@/lib/cost/tracker'

function getClientIp(request: Request): string {
  return (
    request.headers.get('x-forwarded-for')?.split(',')[0].trim() ??
    request.headers.get('x-real-ip') ??
    'unknown'
  )
}

export async function POST(request: Request): Promise<Response> {
  const traceId = generateTraceId()
  const start = Date.now()

  const inner = await handlePost(request, traceId, start)
  const headers = new Headers(inner.headers)
  headers.set('X-Trace-Id', traceId)
  return new Response(inner.body, { status: inner.status, headers })
}

async function handlePost(request: Request, traceId: string, start: number): Promise<Response> {
  const ip = getClientIp(request)

  if (!chatRateLimiter.check(ip)) {
    logger.warn('api/chat: rate limit exceeded', { trace_id: traceId, ip: maskIp(ip) })
    metricsCollector.record({
      timestamp: start,
      route: '/api/chat',
      latencyMs: Date.now() - start,
      statusCode: 429,
      errorCode: 'RATE_LIMIT_EXCEEDED',
    })
    return apiError(429, 'RATE_LIMIT_EXCEEDED', 'Too many requests. Please wait before sending another message.', undefined, { 'Retry-After': '60' })
  }

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return apiError(400, 'BAD_REQUEST', 'Invalid JSON body.')
  }

  let parsed: { query: string; response_mode: 'short' | 'detailed' }
  try {
    parsed = ChatRequestSchema.parse(body)
  } catch (err) {
    if (err instanceof ZodError) {
      return apiError(422, 'VALIDATION_ERROR', 'Validation failed.', err.errors)
    }
    return apiError(400, 'BAD_REQUEST', 'Bad request.')
  }

  const { query, response_mode } = parsed
  logger.info('api/chat: request', { trace_id: traceId, query: query.slice(0, 80), response_mode, ip: maskIp(ip) })

  try {
    const ragContext = await ragCircuit.execute(() => getRagPipeline().run(query))
    const generatedAnswer = await answerCircuit.execute(() =>
      getAnswerPipeline().run(ragContext, response_mode),
    )

    const latencyMs = Date.now() - start
    logger.info('api/chat: response', {
      trace_id: traceId,
      query_type: generatedAnswer.query_type,
      insufficient: generatedAnswer.insufficient_context,
      is_refusal: generatedAnswer.is_refusal,
      citations: generatedAnswer.citations.length,
      latency_ms: latencyMs,
    })

    if (generatedAnswer.token_usage) {
      costTracker.track(generatedAnswer.token_usage)
    }

    metricsCollector.record({
      timestamp: start,
      route: '/api/chat',
      latencyMs,
      statusCode: 200,
      queryType: generatedAnswer.query_type,
    })

    return jsonResponse({
      answer: generatedAnswer.answer,
      citations: generatedAnswer.citations,
      confidence_score: generatedAnswer.confidence_score,
      response_mode: generatedAnswer.answer_mode,
      query_type: generatedAnswer.query_type,
      insufficient_context: generatedAnswer.insufficient_context,
      is_refusal: generatedAnswer.is_refusal,
      token_usage: generatedAnswer.token_usage,
    })
  } catch (err) {
    const error = err instanceof Error ? err : new Error(String(err))
    const latencyMs = Date.now() - start
    logger.error('api/chat: pipeline error', { trace_id: traceId, error: error.message, latency_ms: latencyMs })

    const msg = error.message.toLowerCase()
    const isServiceError =
      msg.includes('qdrant') ||
      msg.includes('econnrefused') ||
      msg.includes('enotfound') ||
      msg.includes('quota') ||
      msg.includes('rate limit') ||
      msg.includes('timeout') ||
      msg.includes('503') ||
      msg.includes('unavailable') ||
      msg.includes('circuit breaker')

    const statusCode = isServiceError ? 503 : 500
    const errorCode = isServiceError ? 'SERVICE_UNAVAILABLE' : 'INTERNAL_SERVER_ERROR'

    metricsCollector.record({
      timestamp: start,
      route: '/api/chat',
      latencyMs,
      statusCode,
      errorCode,
    })

    if (isServiceError) {
      return apiError(503, 'SERVICE_UNAVAILABLE', 'The service is temporarily unavailable. Please try again shortly.')
    }

    return apiError(500, 'INTERNAL_SERVER_ERROR', 'An unexpected error occurred.')
  }
}
