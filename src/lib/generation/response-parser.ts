export interface ParsedResponse {
  answer: string
  has_insufficient_signal: boolean
}

// Only flag as insufficient when the response contains NO useful answer at all.
// Partial answers ("I don't have data on X but here's Y") should pass through.
const INSUFFICIENT_SIGNALS: RegExp[] = [
  /no (mutual fund|fund) (information|data) (is |was )?(available|provided|found) in (the |my )?context/i,
  /the context (contains?|has) no (useful |relevant )?(information|data)/i,
  /\(no context available\)/i,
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
