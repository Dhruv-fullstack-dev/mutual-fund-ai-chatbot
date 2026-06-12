'use client'

import { ExternalLink, Calendar } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import type { ChatResponse } from '@/lib/api/schemas'

type Citation = ChatResponse['citations'][number]

interface CitationCardProps {
  citation: Citation
  index: number
}

function formatSource(source: string): string {
  if (source === 'value_research') return 'Value Research'
  if (source === 'morningstar') return 'Morningstar India'
  return source
    .split('_')
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ')
}

function formatSection(section: string): string {
  return section
    .split('_')
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ')
}

export function CitationCard({ citation, index }: CitationCardProps) {
  return (
    <a
      href={citation.source_url}
      target="_blank"
      rel="noopener noreferrer"
      className="group flex items-start gap-3 p-3 rounded-lg border border-slate-200 bg-slate-50 hover:border-blue-300 hover:bg-blue-50 transition-colors text-left"
      data-testid="citation-card"
      aria-label={`Source ${index + 1}: ${citation.fund_name} from ${formatSource(citation.source_name)}`}
    >
      <span className="shrink-0 w-5 h-5 rounded-full bg-slate-200 group-hover:bg-blue-200 text-slate-600 group-hover:text-blue-700 flex items-center justify-center text-xs font-bold transition-colors">
        {index + 1}
      </span>
      <div className="flex-1 min-w-0">
        <p className="text-sm font-medium text-slate-800 group-hover:text-blue-800 truncate transition-colors">
          {citation.fund_name}
        </p>
        <div className="flex items-center gap-2 mt-1 flex-wrap">
          <Badge variant="secondary" className="text-xs px-1.5 py-0">
            {formatSource(citation.source_name)}
          </Badge>
          <span className="text-xs text-slate-500">{formatSection(citation.section_name)}</span>
          {citation.last_scraped_date && (
            <span className="flex items-center gap-0.5 text-xs text-slate-400">
              <Calendar className="w-3 h-3" />
              {citation.last_scraped_date}
            </span>
          )}
        </div>
      </div>
      <ExternalLink className="w-3.5 h-3.5 text-slate-400 group-hover:text-blue-500 shrink-0 mt-0.5 transition-colors" />
    </a>
  )
}
