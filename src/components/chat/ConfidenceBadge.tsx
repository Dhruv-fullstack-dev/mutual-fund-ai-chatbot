'use client'

import { Badge } from '@/components/ui/badge'
import { cn } from '@/lib/utils'

interface ConfidenceBadgeProps {
  score: number
  className?: string
}

function getConfidenceLabel(score: number): string {
  if (score >= 0.8) return 'High confidence'
  if (score >= 0.6) return 'Medium confidence'
  if (score >= 0.4) return 'Low confidence'
  return 'Very low confidence'
}

function getConfidenceVariant(score: number): 'success' | 'info' | 'warning' | 'secondary' {
  if (score >= 0.8) return 'success'
  if (score >= 0.6) return 'info'
  if (score >= 0.4) return 'warning'
  return 'secondary'
}

export function ConfidenceBadge({ score, className }: ConfidenceBadgeProps) {
  const pct = Math.round(score * 100)
  const label = getConfidenceLabel(score)
  const variant = getConfidenceVariant(score)

  return (
    <Badge
      variant={variant}
      className={cn('gap-1', className)}
      title={`Confidence score: ${pct}%`}
      data-testid="confidence-badge"
      aria-label={`${label}: ${pct}%`}
    >
      <span className="tabular-nums">{pct}%</span>
      <span className="font-normal opacity-80">{label}</span>
    </Badge>
  )
}
