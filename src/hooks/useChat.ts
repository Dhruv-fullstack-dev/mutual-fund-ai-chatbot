'use client'

import { useState, useCallback } from 'react'
import { useMutation } from '@tanstack/react-query'
import type { ChatResponse } from '@/lib/api/schemas'
import type { ChatMessage, UserMessage, AssistantMessage } from '@/lib/types/ui'

function generateId(): string {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`
}

async function sendChatMessage(payload: {
  query: string
  response_mode: 'short' | 'detailed'
}): Promise<ChatResponse> {
  const res = await fetch('/api/chat', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  })

  const data = (await res.json()) as unknown

  if (!res.ok) {
    // API error shape: { error: string, code: string }
    const err = data as { error?: string }
    throw new Error(err?.error ?? `Request failed: ${res.status}`)
  }

  return data as ChatResponse
}

export function useChat() {
  const [messages, setMessages] = useState<ChatMessage[]>([])

  const mutation = useMutation({
    mutationFn: sendChatMessage,
    onMutate: (variables) => {
      const userMessage: UserMessage = {
        id: generateId(),
        role: 'user',
        content: variables.query,
        response_mode: variables.response_mode,
        timestamp: new Date(),
      }
      setMessages((prev) => {
        const last = prev[prev.length - 1]
        // On retry the last message is the same user query — replace it to avoid duplicates
        if (last?.role === 'user' && last.content === variables.query) {
          return [...prev.slice(0, -1), userMessage]
        }
        return [...prev, userMessage]
      })
      return { userMessage }
    },
    onSuccess: (data) => {
      const assistantMessage: AssistantMessage = {
        id: generateId(),
        role: 'assistant',
        content: data.answer,
        response: data,
        timestamp: new Date(),
      }
      setMessages((prev) => [...prev, assistantMessage])
    },
    // On error: keep the user message visible so the user sees what failed
    // and so the retry button can find the correct message to retry.
  })

  const sendMessage = useCallback(
    (query: string, response_mode: 'short' | 'detailed' = 'short') => {
      if (mutation.isPending) return
      mutation.mutate({ query, response_mode })
    },
    [mutation],
  )

  const clearHistory = useCallback(() => {
    setMessages([])
    mutation.reset()
  }, [mutation])

  return {
    messages,
    sendMessage,
    clearHistory,
    isPending: mutation.isPending,
    error: mutation.error,
    lastResponse: mutation.data ?? null,
  }
}
