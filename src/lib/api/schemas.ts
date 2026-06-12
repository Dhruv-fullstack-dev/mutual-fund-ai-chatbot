import { z } from 'zod'

export const ChatRequestSchema = z.object({
  query: z
    .string({ required_error: 'query is required' })
    .trim()
    .min(1, 'query must not be empty')
    .max(1000, 'query must not exceed 1000 characters'),
  response_mode: z.enum(['short', 'detailed']).default('short'),
})

export type ChatRequest = z.infer<typeof ChatRequestSchema>

export const CitationSchema = z.object({
  fund_name: z.string(),
  source_name: z.string(),
  source_url: z.string(),
  section_name: z.string(),
  last_scraped_date: z.string(),
})

export const TokenUsageSchema = z.object({
  prompt_tokens: z.number(),
  completion_tokens: z.number(),
  total_tokens: z.number(),
})

export const ChatResponseSchema = z.object({
  answer: z.string(),
  citations: z.array(CitationSchema),
  confidence_score: z.number(),
  response_mode: z.enum(['short', 'detailed']),
  query_type: z.string(),
  insufficient_context: z.boolean(),
  is_refusal: z.boolean(),
  token_usage: TokenUsageSchema.nullable(),
})

export type ChatResponse = z.infer<typeof ChatResponseSchema>
