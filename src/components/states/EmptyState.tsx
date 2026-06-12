'use client'

import { motion } from 'framer-motion'
import { TrendingUp, Search, BarChart2, HelpCircle } from 'lucide-react'

const STARTER_QUESTIONS = [
  { icon: <TrendingUp className="w-4 h-4" />, text: 'What is SBI Bluechip Fund and its investment objective?' },
  { icon: <BarChart2 className="w-4 h-4" />, text: 'What are the 1-year and 3-year returns of HDFC Mid-Cap Opportunities Fund?' },
  { icon: <Search className="w-4 h-4" />, text: 'What is the expense ratio of Parag Parikh Flexi Cap Fund?' },
  { icon: <HelpCircle className="w-4 h-4" />, text: 'What does the riskometer on a mutual fund mean?' },
]

interface EmptyStateProps {
  onQuestionClick: (question: string) => void
}

export function EmptyState({ onQuestionClick }: EmptyStateProps) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4 }}
      className="flex flex-col items-center justify-center h-full px-4 py-12 text-center"
      data-testid="empty-state"
    >
      <div className="w-14 h-14 rounded-full bg-blue-100 flex items-center justify-center mb-4">
        <TrendingUp className="w-7 h-7 text-blue-600" />
      </div>

      <h2 className="text-xl font-semibold text-slate-900 mb-2">
        Mutual Fund Research Assistant
      </h2>
      <p className="text-slate-500 text-sm max-w-sm mb-8">
        Ask questions about Indian mutual funds — NAV, returns, expense ratios, fund objectives,
        risk ratings, and more. All answers are grounded in real fund data.
      </p>

      <div className="w-full max-w-lg space-y-2">
        <p className="text-xs font-medium text-slate-400 uppercase tracking-wide mb-3">
          Try asking…
        </p>
        {STARTER_QUESTIONS.map((q) => (
          <button
            key={q.text}
            onClick={() => onQuestionClick(q.text)}
            className="w-full flex items-center gap-3 p-3 rounded-lg border border-slate-200 bg-white text-left text-sm text-slate-700 hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
          >
            <span className="shrink-0 text-slate-400">{q.icon}</span>
            <span>{q.text}</span>
          </button>
        ))}
      </div>

      <p className="mt-8 text-xs text-slate-400">
        For educational purposes only — not investment advice.
      </p>
    </motion.div>
  )
}
