export interface ParsedResponse {
  answer: string
  has_insufficient_signal: boolean
}

// Phrases Gemini returns when context is missing the answer
const INSUFFICIENT_SIGNALS: RegExp[] = [
  /i don'?t have enough information/i,
  /not (enough|sufficient) (information|context|data)/i,
  /cannot (find|locate|determine)/i,
  /the (context|provided (information|context)) (does not|doesn'?t) (contain|include|mention)/i,
  /no information (about|on|regarding) (this|that|the)/i,
  /this (information|data) (is not|isn'?t) (available|present) in (the |my )?sources?/i,
  /based on the provided context,? (i cannot|there is no)/i,
]

export function parseResponse(rawText: string): ParsedResponse {
  const answer = rawText.trim()
  // An empty response (e.g. blocked by safety filters) has no usable answer
  if (answer.length === 0) {
    return { answer, has_insufficient_signal: true }
  }
  const has_insufficient_signal = INSUFFICIENT_SIGNALS.some(p => p.test(answer))
  return { answer, has_insufficient_signal }
}
