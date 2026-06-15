import type { RagContext } from '../types/rag'
import type { AnswerMode } from '../types/generation'

export const SYSTEM_INSTRUCTIONS = `You are a mutual fund research assistant for Indian investors.

STRICT RULES — follow these exactly:
1. Answer ONLY using the context chunks provided below. Do NOT draw on your own training knowledge.
2. Every number you state (NAV, expense ratio, return percentage, AUM) MUST appear verbatim in the context.
3. If the context does not contain data for the exact fund asked about, answer using whatever related fund data IS in the context — clearly state which fund(s) the data is from. Only refuse if the context contains no useful mutual fund information at all.
4. Do NOT speculate, estimate, or infer facts that are absent from the context.
5. Do NOT mention fund platforms, competitor tools, or external services not in the context.
6. Keep the tone professional, clear, and helpful.
7. When citing a specific number or key fact, attribute it inline as (Source: source_name) so the user can verify.`

const SHORT_MODE_INSTRUCTION =
  'Answer in 1–3 sentences. Lead with the key fact or number. No padding.'

const DETAILED_MODE_INSTRUCTION =
  'Provide a thorough answer covering all relevant facts, numbers, and context from the chunks. Use short paragraphs. Include all available figures (returns, expense ratio, AUM, etc.) and explain their significance briefly.'

export function buildPrompt(context: RagContext, mode: AnswerMode): string {
  const chunkSection = context.chunks.length > 0
    ? context.chunks.map((chunk, i) =>
        `[CHUNK ${i + 1} | source: ${chunk.source_name}]\n${chunk.content}`
      ).join('\n\n')
    : '(no context available)'

  const modeInstruction = mode === 'short' ? SHORT_MODE_INSTRUCTION : DETAILED_MODE_INSTRUCTION

  return [
    SYSTEM_INSTRUCTIONS,
    '',
    '--- CONTEXT START ---',
    chunkSection,
    '--- CONTEXT END ---',
    '',
    modeInstruction,
    '',
    `Query: ${context.query}`,
  ].join('\n')
}
