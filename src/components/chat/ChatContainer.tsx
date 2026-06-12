'use client'

import { useEffect, useRef, useState, useCallback } from 'react'
import { Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { ChatMessage } from './ChatMessage'
import { ChatInput } from './ChatInput'
import { EmptyState } from '@/components/states/EmptyState'
import { LoadingState } from '@/components/states/LoadingState'
import { ErrorState } from '@/components/states/ErrorState'
import { useChat } from '@/hooks/useChat'
import type { ChatFormValues } from '@/lib/types/ui'

export function ChatContainer() {
  const { messages, sendMessage, clearHistory, isPending, error } = useChat()
  const scrollRef = useRef<HTMLDivElement>(null)
  const [pendingQuery, setPendingQuery] = useState<string>('')

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight
    }
  }, [messages, isPending])

  const handleSubmit = useCallback(
    (values: ChatFormValues) => {
      sendMessage(values.query, values.response_mode)
    },
    [sendMessage],
  )

  const handleSuggestedQuestion = useCallback((question: string) => {
    setPendingQuery(question)
  }, [])

  const handleStarterQuestion = useCallback((question: string) => {
    setPendingQuery(question)
  }, [])

  const handlePendingQueryConsumed = useCallback(() => {
    setPendingQuery('')
  }, [])

  // Show empty state only when there are no messages, nothing is loading, and no error.
  // An error with no messages (first message fails) must show ErrorState, not EmptyState.
  const isEmpty = messages.length === 0 && !isPending && !error

  return (
    <div className="flex flex-col h-full" data-testid="chat-container">
      {/* Chat header */}
      <div className="flex items-center justify-between px-4 py-3 border-b border-slate-200 bg-white">
        <div>
          <h1 className="text-sm font-semibold text-slate-900">Chat</h1>
          {messages.length > 0 && (
            <p className="text-xs text-slate-400">{messages.length / 2 | 0} exchanges this session</p>
          )}
        </div>
        {messages.length > 0 && (
          <Button
            variant="ghost"
            size="sm"
            onClick={clearHistory}
            className="text-slate-400 hover:text-red-500 h-7 px-2"
            aria-label="Clear chat history"
            data-testid="clear-history-button"
          >
            <Trash2 className="w-3.5 h-3.5 mr-1" />
            Clear
          </Button>
        )}
      </div>

      {/* Message area */}
      <div
        ref={scrollRef}
        className="flex-1 overflow-y-auto chat-scroll py-2"
        role="log"
        aria-label="Chat messages"
        aria-live="polite"
        data-testid="chat-log"
      >
        {isEmpty ? (
          <EmptyState onQuestionClick={handleStarterQuestion} />
        ) : (
          <>
            {messages.map((message) => (
              <ChatMessage
                key={message.id}
                message={message}
                onSuggestedQuestion={handleSuggestedQuestion}
              />
            ))}
            {isPending && <LoadingState />}
            {error && !isPending && (
              <ErrorState
                message={error.message}
                onRetry={() => {
                  const lastUserMsg = [...messages].reverse().find((m) => m.role === 'user')
                  if (lastUserMsg && lastUserMsg.role === 'user') {
                    sendMessage(lastUserMsg.content, lastUserMsg.response_mode)
                  }
                }}
              />
            )}
          </>
        )}
      </div>

      {/* Input */}
      <ChatInput
        onSubmit={handleSubmit}
        isPending={isPending}
        initialQuery={pendingQuery || undefined}
        onInitialQueryConsumed={handlePendingQueryConsumed}
      />
    </div>
  )
}
