'use client'

import { motion } from 'framer-motion'
import { User } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Separator } from '@/components/ui/separator'
import { ConfidenceBadge } from './ConfidenceBadge'
import { CitationCard } from './CitationCard'
import { SuggestedQuestions } from './SuggestedQuestions'
import type { ChatMessage as ChatMessageType } from '@/lib/types/ui'

interface ChatMessageProps {
  message: ChatMessageType
  onSuggestedQuestion: (question: string) => void
}

const FOLLOW_UP_SUGGESTIONS: Record<string, string[]> = {
  mutual_fund_query: [
    'What is the expense ratio?',
    'Who is the fund manager?',
    'What are the top holdings?',
  ],
  greeting: [],
  follow_up: [],
  out_of_domain: [],
}

export function ChatMessage({ message, onSuggestedQuestion }: ChatMessageProps) {
  if (message.role === 'user') {
    return (
      <motion.div
        initial={{ opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.2 }}
        className="flex gap-3 justify-end px-4 py-2"
        data-testid="user-message"
      >
        <div className="max-w-[75%] rounded-2xl rounded-tr-sm bg-blue-600 text-white px-4 py-3">
          <p className="text-sm leading-relaxed">{message.content}</p>
          <div className="flex items-center justify-between mt-1.5 gap-2">
            <Badge variant="secondary" className="text-xs px-1.5 py-0 bg-blue-500/40 text-blue-100 border-0">
              {message.response_mode}
            </Badge>
            <time className="text-xs text-blue-200 tabular-nums">
              {message.timestamp.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
            </time>
          </div>
        </div>
        <div className="w-8 h-8 rounded-full bg-slate-200 flex items-center justify-center shrink-0 mt-0.5">
          <User className="w-4 h-4 text-slate-600" />
        </div>
      </motion.div>
    )
  }

  const { response } = message
  const isRefusal = response.is_refusal
  const isInsufficient = response.insufficient_context
  const suggestions = FOLLOW_UP_SUGGESTIONS[response.query_type] ?? []

  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25 }}
      className="flex gap-3 px-4 py-2"
      data-testid="assistant-message"
    >
      <div className="w-8 h-8 rounded-full bg-blue-100 flex items-center justify-center shrink-0 mt-0.5">
        <span className="text-blue-700 text-xs font-bold">AI</span>
      </div>

      <div className="flex-1 min-w-0">
        <div className="rounded-2xl rounded-tl-sm bg-white border border-slate-200 shadow-sm px-4 py-3">
          {/* Answer content — plain text with whitespace preserved */}
          <p
            className="text-sm leading-relaxed text-slate-800 whitespace-pre-wrap"
            data-testid="answer-content"
          >
            {response.answer}
          </p>

          {/* Metadata row */}
          <div className="flex items-center gap-2 mt-3 pt-3 border-t border-slate-100 flex-wrap">
            {!isRefusal && !isInsufficient && (
              <ConfidenceBadge score={response.confidence_score} />
            )}
            <Badge variant="outline" className="text-xs text-slate-400 border-slate-200">
              {response.response_mode}
            </Badge>
            {isRefusal && (
              <Badge variant="secondary" className="text-xs">
                Out of scope
              </Badge>
            )}
            {isInsufficient && !isRefusal && (
              <Badge variant="warning" className="text-xs">
                Limited data
              </Badge>
            )}
            <time className="ml-auto text-xs text-slate-400 tabular-nums">
              {message.timestamp.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
            </time>
          </div>
        </div>

        {/* Citations */}
        {response.citations.length > 0 && (
          <div className="mt-2 space-y-1.5" data-testid="citations-section">
            <p className="text-xs font-medium text-slate-400 px-1">Sources</p>
            {response.citations.map((citation, i) => (
              <CitationCard key={`${citation.source_url}-${i}`} citation={citation} index={i} />
            ))}
          </div>
        )}

        {/* Suggested follow-ups */}
        {!isRefusal && suggestions.length > 0 && (
          <>
            <Separator className="my-2" />
            <SuggestedQuestions questions={suggestions} onSelect={onSuggestedQuestion} />
          </>
        )}
      </div>
    </motion.div>
  )
}
