import { CircuitBreaker } from '../reliability/circuit-breaker'

export const ragCircuit = new CircuitBreaker('qdrant-rag', {
  failureThreshold: 5,
  successThreshold: 2,
  timeoutMs: 30_000,
})

export const answerCircuit = new CircuitBreaker('gemini-answer', {
  failureThreshold: 5,
  successThreshold: 2,
  timeoutMs: 60_000,
})

export function resetAllCircuits(): void {
  ragCircuit.reset()
  answerCircuit.reset()
}

export function getCircuitStatus(): Record<string, string> {
  return {
    rag: ragCircuit.getState(),
    answer: answerCircuit.getState(),
  }
}
