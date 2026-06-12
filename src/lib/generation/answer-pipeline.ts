import type { RagContext } from '../types/rag'
import type { AnswerMode, GeneratedAnswer, GeminiOptions } from '../types/generation'
import { GeminiService } from './gemini-service'
import { buildPrompt } from './prompt-builder'
import { parseResponse } from './response-parser'
import { logger } from '../logger'

// Witty, context-aware refusal messages for out-of-domain queries
function buildOodRefusal(query: string): string {
  const q = query.toLowerCase()
  if (/cricket|ipl|football|soccer|badminton|tennis|match|innings|wicket/i.test(q)) {
    return "Sounds like an exciting game! I only track fund performance, not match scores. Ask me about SIP, CAGR, or the best large-cap funds instead!"
  }
  if (/python|javascript|typescript|html|css|code|programming|algorithm|debug|compile/i.test(q)) {
    return "I don't write code, but I'm fluent in the language of mutual funds — NAV, expense ratios, and CAGR. What fund would you like to explore?"
  }
  if (/weather|rain|forecast|temperature|humidity|monsoon/i.test(q)) {
    return "I can't predict the weather, but I can tell you how funds have performed through every market season. Ask me about fund returns or risk ratings!"
  }
  if (/movie|film|series|actor|actress|bollywood|ott/i.test(q)) {
    return "Great taste! For fund recommendations, I'm your go-to analyst. Ask me about equity funds, ELSS, or portfolio allocation."
  }
  if (/bitcoin|crypto|ethereum|nft|blockchain|token/i.test(q)) {
    return "Crypto is beyond my scope, but if you're interested in market-linked growth, I know mutual funds inside out. Try asking about equity or index funds!"
  }
  if (/recipe|cook|food|restaurant|meal|biryani/i.test(q)) {
    return "Can't help in the kitchen, but I can help you cook up a solid investment portfolio! Ask me about diversified mutual funds or SIP strategies."
  }
  if (/doctor|hospital|medicine|disease|treatment|fever|vaccine/i.test(q)) {
    return "For medical advice, please consult a doctor. For financial health though, I'm at your service — ask me about mutual funds!"
  }
  if (/horoscope|astrology|zodiac|rashi|kundali/i.test(q)) {
    return "The stars can't predict markets, but data can! Ask me about fund performance, risk levels, or the best SIP options for your goals."
  }
  if (/election|vote|parliament|minister|government|BJP|Congress/i.test(q)) {
    return "I stay out of politics and focus on portfolios! Ask me how different fund categories perform across market cycles instead."
  }
  return "I'm specialized in Indian mutual funds and can't help with that. Try asking about fund NAV, expense ratios, historical returns, or SIP planning!"
}

export class AnswerPipeline {
  private readonly gemini: GeminiService

  constructor(apiKeyOrService: string | GeminiService, options: GeminiOptions = {}) {
    this.gemini = typeof apiKeyOrService === 'string'
      ? new GeminiService(apiKeyOrService, options)
      : apiKeyOrService
  }

  async run(context: RagContext, mode: AnswerMode = 'short'): Promise<GeneratedAnswer> {
    logger.info('AnswerPipeline: running', {
      query_type: context.query_type,
      mode,
      chunks: context.chunks.length,
      insufficient: context.insufficient_context,
    })

    // Greeting — fixed response, no Gemini call
    if (context.query_type === 'greeting') {
      return {
        query: context.query,
        answer: "Hello! I'm your mutual fund research assistant. I can help you with NAV, expense ratios, fund performance, holdings, tax-saving options, and SIP strategies for Indian mutual funds. What would you like to know?",
        answer_mode: mode,
        citations: [],
        confidence_score: 1,
        token_usage: null,
        model: null,
        query_type: 'greeting',
        insufficient_context: false,
        is_refusal: false,
        refusal_reason: null,
      }
    }

    // Out-of-domain — witty refusal, no Gemini call
    if (context.insufficient_context && context.query_type === 'out_of_domain') {
      const refusal = buildOodRefusal(context.query)
      logger.info('AnswerPipeline: out-of-domain refusal', { query: context.query })
      return {
        query: context.query,
        answer: refusal,
        answer_mode: mode,
        citations: [],
        confidence_score: 0,
        token_usage: null,
        model: null,
        query_type: 'out_of_domain',
        insufficient_context: true,
        is_refusal: true,
        refusal_reason: refusal,
      }
    }

    // Insufficient context — no Gemini call (hallucination prevention)
    if (context.insufficient_context) {
      const message =
        "I don't have enough information in my knowledge base to answer that accurately. " +
        "The fund may not be indexed yet, or the specific data isn't available. " +
        "Try rephrasing your question or asking about a specific well-known fund."
      logger.info('AnswerPipeline: insufficient context — refusing', {
        confidence: context.confidence_score,
      })
      return {
        query: context.query,
        answer: message,
        answer_mode: mode,
        citations: [],
        confidence_score: context.confidence_score,
        token_usage: null,
        model: null,
        query_type: context.query_type,
        insufficient_context: true,
        is_refusal: true,
        refusal_reason: message,
      }
    }

    // Generate answer via Gemini
    const prompt = buildPrompt(context, mode)
    logger.debug('AnswerPipeline: calling Gemini', { model: this.gemini.getModelName(), prompt_chars: prompt.length })

    const { text, usage } = await this.gemini.generate(prompt)
    const { answer, has_insufficient_signal } = parseResponse(text)

    // If Gemini itself says it lacks context, treat as insufficient
    if (has_insufficient_signal) {
      logger.info('AnswerPipeline: Gemini signaled insufficient context', { answer })
      return {
        query: context.query,
        answer,
        answer_mode: mode,
        citations: [],
        confidence_score: context.confidence_score,
        token_usage: usage,
        model: this.gemini.getModelName(),
        query_type: context.query_type,
        insufficient_context: true,
        is_refusal: false,
        refusal_reason: null,
      }
    }

    logger.info('AnswerPipeline: answer generated', {
      query_type: context.query_type,
      citations: context.citations.length,
      tokens: usage.total_tokens,
    })

    return {
      query: context.query,
      answer,
      answer_mode: mode,
      citations: context.citations,
      confidence_score: context.confidence_score,
      token_usage: usage,
      model: this.gemini.getModelName(),
      query_type: context.query_type,
      insufficient_context: false,
      is_refusal: false,
      refusal_reason: null,
    }
  }
}
