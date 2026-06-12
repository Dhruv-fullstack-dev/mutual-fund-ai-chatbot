'use client'

import { motion } from 'framer-motion'
import { AlertCircle, RefreshCw } from 'lucide-react'
import { Button } from '@/components/ui/button'

interface ErrorStateProps {
  message?: string
  onRetry?: () => void
}

export function ErrorState({ message, onRetry }: ErrorStateProps) {
  const displayMessage =
    message ?? 'Something went wrong while processing your request. Please try again.'

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.2 }}
      className="flex gap-3 p-4"
      data-testid="error-state"
    >
      <div className="w-8 h-8 rounded-full bg-red-100 flex items-center justify-center shrink-0 mt-0.5">
        <AlertCircle className="w-4 h-4 text-red-600" />
      </div>
      <div className="flex-1">
        <p className="text-sm text-red-700 font-medium mb-1">Error</p>
        <p className="text-sm text-slate-600">{displayMessage}</p>
        {onRetry && (
          <Button
            variant="ghost"
            size="sm"
            onClick={onRetry}
            className="mt-2 text-slate-500 hover:text-slate-700 px-0 h-auto"
          >
            <RefreshCw className="w-3 h-3 mr-1" />
            Try again
          </Button>
        )}
      </div>
    </motion.div>
  )
}
