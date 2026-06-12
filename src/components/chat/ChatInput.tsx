'use client'

import { useEffect, useRef } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { Send, AlignLeft, AlignJustify } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { cn } from '@/lib/utils'
import type { ChatFormValues } from '@/lib/types/ui'

const ChatFormSchema = z.object({
  query: z
    .string()
    .trim()
    .min(1, 'Please enter a question')
    .max(1000, 'Question must be 1000 characters or fewer'),
  response_mode: z.enum(['short', 'detailed']),
})

interface ChatInputProps {
  onSubmit: (values: ChatFormValues) => void
  isPending: boolean
  initialQuery?: string
  onInitialQueryConsumed?: () => void
}

export function ChatInput({ onSubmit, isPending, initialQuery, onInitialQueryConsumed }: ChatInputProps) {
  const textareaRef = useRef<HTMLTextAreaElement | null>(null)

  const {
    register,
    handleSubmit,
    reset,
    setValue,
    watch,
    formState: { errors },
  } = useForm<ChatFormValues>({
    resolver: zodResolver(ChatFormSchema),
    defaultValues: { query: '', response_mode: 'short' },
  })

  const query = watch('query')
  const mode = watch('response_mode')

  useEffect(() => {
    if (initialQuery) {
      setValue('query', initialQuery)
      textareaRef.current?.focus()
      onInitialQueryConsumed?.()
    }
  }, [initialQuery, setValue, onInitialQueryConsumed])

  const { ref: registerRef, ...registerProps } = register('query')

  function handleFormSubmit(values: ChatFormValues) {
    onSubmit(values)
    reset({ query: '', response_mode: values.response_mode })
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      void handleSubmit(handleFormSubmit)()
    }
  }

  return (
    <form
      onSubmit={handleSubmit(handleFormSubmit)}
      className="border-t border-slate-200 bg-white p-4"
      data-testid="chat-input-form"
      noValidate
    >
      {/* Mode selector */}
      <div className="flex items-center gap-1.5 mb-3" role="group" aria-label="Response mode">
        <span className="text-xs text-slate-500 mr-1">Mode:</span>
        {(['short', 'detailed'] as const).map((m) => (
          <button
            key={m}
            type="button"
            onClick={() => setValue('response_mode', m)}
            className={cn(
              'flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium transition-colors border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500',
              mode === m
                ? 'bg-blue-600 text-white border-blue-600'
                : 'bg-white text-slate-500 border-slate-200 hover:border-slate-300',
            )}
            aria-pressed={mode === m}
            aria-label={`${m === 'short' ? 'Short' : 'Detailed'} response mode`}
            data-testid={`mode-${m}`}
          >
            {m === 'short' ? <AlignLeft className="w-3 h-3" /> : <AlignJustify className="w-3 h-3" />}
            {m === 'short' ? 'Short' : 'Detailed'}
          </button>
        ))}
      </div>

      {/* Textarea + send */}
      <div className="flex gap-2 items-end">
        <div className="flex-1">
          <Textarea
            {...registerProps}
            ref={(el) => {
              registerRef(el)
              textareaRef.current = el
            }}
            placeholder="Ask about a mutual fund… (Enter to send, Shift+Enter for newline)"
            className={cn(
              'min-h-[52px] max-h-[140px] overflow-y-auto',
              errors.query && 'border-red-400 focus-visible:ring-red-400',
            )}
            onKeyDown={handleKeyDown}
            aria-label="Chat input"
            aria-invalid={!!errors.query}
            aria-describedby={errors.query ? 'query-error' : undefined}
            disabled={isPending}
            rows={2}
            data-testid="chat-textarea"
          />
          {errors.query && (
            <p id="query-error" className="text-xs text-red-500 mt-1" role="alert">
              {errors.query.message}
            </p>
          )}
        </div>
        <Button
          type="submit"
          size="icon"
          disabled={isPending || !query.trim()}
          aria-label="Send message"
          data-testid="send-button"
          className="shrink-0 mb-0.5"
        >
          <Send className="w-4 h-4" />
        </Button>
      </div>

      <p className="text-xs text-slate-400 mt-2 text-center">
        {query.length}/1000 characters · For educational use only
      </p>
    </form>
  )
}
