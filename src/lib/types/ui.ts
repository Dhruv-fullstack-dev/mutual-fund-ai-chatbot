import type { ChatResponse } from '@/lib/api/schemas'

export type MessageRole = 'user' | 'assistant'

export interface UserMessage {
  id: string
  role: 'user'
  content: string
  response_mode: 'short' | 'detailed'
  timestamp: Date
}

export interface AssistantMessage {
  id: string
  role: 'assistant'
  content: string
  response: ChatResponse
  timestamp: Date
}

export type ChatMessage = UserMessage | AssistantMessage

export interface ChatFormValues {
  query: string
  response_mode: 'short' | 'detailed'
}

export interface MetadataResponse {
  collection: string
  collection_exists: boolean
  points_count: number
  vectors_count: number
  collection_status: string
  model: {
    embedding: string
    generation: string
    embedding_dimensions: number
  }
  sources: string[]
  timestamp: string
}

export interface HealthResponse {
  status: 'ok' | 'degraded'
  services: {
    qdrant: { status: string; [key: string]: unknown }
    gemini: { status: string; model: string }
  }
  version: string
  timestamp: string
}

export interface RefreshStatusResponse {
  collection: string
  status: string
  vectors_count: number
  points_count: number
  message?: string
  timestamp: string
}

export type RefreshState = 'idle' | 'refreshing' | 'done' | 'error'
