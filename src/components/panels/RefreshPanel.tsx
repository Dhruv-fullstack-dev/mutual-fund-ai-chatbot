'use client'

import { motion, AnimatePresence } from 'framer-motion'
import { Database, RefreshCw, CheckCircle, AlertCircle, Layers, Clock } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Separator } from '@/components/ui/separator'
import { Skeleton } from '@/components/ui/skeleton'
import { useMetadata } from '@/hooks/useMetadata'
import { useRefreshStatus } from '@/hooks/useRefreshStatus'
import { cn } from '@/lib/utils'

function formatTimestamp(iso: string): string {
  try {
    return new Date(iso).toLocaleString('en-IN', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    })
  } catch {
    return iso
  }
}

export function RefreshPanel() {
  const metadata = useMetadata()
  const { data: status, refreshState, triggerRefresh, isRefreshing } = useRefreshStatus()

  const isLoading = metadata.isLoading
  const hasData = metadata.data !== undefined

  return (
    <aside
      className="w-72 shrink-0 border-l border-slate-200 bg-white flex flex-col h-full"
      aria-label="Knowledge base panel"
      data-testid="refresh-panel"
    >
      {/* Header */}
      <div className="px-4 py-3 border-b border-slate-200">
        <div className="flex items-center gap-2">
          <Database className="w-4 h-4 text-slate-500" />
          <h2 className="text-sm font-semibold text-slate-800">Knowledge Base</h2>
        </div>
        <p className="text-xs text-slate-400 mt-0.5">Qdrant vector store status</p>
      </div>

      {/* Stats */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {isLoading ? (
          <div className="space-y-3">
            <Skeleton className="h-4 w-3/4" />
            <Skeleton className="h-4 w-1/2" />
            <Skeleton className="h-4 w-2/3" />
          </div>
        ) : metadata.error ? (
          <div className="flex items-center gap-2 text-red-600 text-sm">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>Unable to load stats</span>
          </div>
        ) : hasData ? (
          <>
            {/* Collection */}
            <div>
              <p className="text-xs font-medium text-slate-500 uppercase tracking-wide mb-2">Collection</p>
              <div className="space-y-2">
                <StatRow
                  label="Status"
                  value={
                    <Badge
                      variant={
                        status?.status === 'green' || status?.status === 'ok'
                          ? 'success'
                          : status?.status === 'not_found'
                            ? 'warning'
                            : 'secondary'
                      }
                      className="text-xs"
                    >
                      {status?.status ?? 'unknown'}
                    </Badge>
                  }
                />
                <StatRow
                  icon={<Layers className="w-3 h-3" />}
                  label="Indexed documents"
                  value={
                    <span className="tabular-nums font-medium">
                      {(metadata.data?.points_count ?? 0).toLocaleString('en-IN')}
                    </span>
                  }
                />
                <StatRow
                  label="Vector count"
                  value={
                    <span className="tabular-nums font-medium">
                      {(metadata.data?.vectors_count ?? 0).toLocaleString('en-IN')}
                    </span>
                  }
                />
              </div>
            </div>

            <Separator />

            {/* Models */}
            <div>
              <p className="text-xs font-medium text-slate-500 uppercase tracking-wide mb-2">Models</p>
              <div className="space-y-2">
                <StatRow
                  label="Embedding"
                  value={
                    <span className="text-xs font-mono text-slate-600 truncate max-w-[130px]" title={metadata.data?.model.embedding}>
                      {metadata.data?.model.embedding}
                    </span>
                  }
                />
                <StatRow
                  label="Generation"
                  value={
                    <span className="text-xs font-mono text-slate-600 truncate max-w-[130px]" title={metadata.data?.model.generation}>
                      {metadata.data?.model.generation}
                    </span>
                  }
                />
              </div>
            </div>

            <Separator />

            {/* Sources */}
            <div>
              <p className="text-xs font-medium text-slate-500 uppercase tracking-wide mb-2">Sources</p>
              <div className="flex flex-wrap gap-1.5">
                {metadata.data?.sources.map((s) => (
                  <Badge key={s} variant="secondary" className="text-xs">
                    {s === 'value_research' ? 'Value Research' : s === 'morningstar' ? 'Morningstar India' : s}
                  </Badge>
                ))}
              </div>
            </div>

            {/* Last refresh */}
            {status?.timestamp && (
              <>
                <Separator />
                <div className="flex items-start gap-1.5 text-xs text-slate-400">
                  <Clock className="w-3 h-3 mt-0.5 shrink-0" />
                  <div>
                    <span className="block font-medium">Last checked</span>
                    <span>{formatTimestamp(status.timestamp)}</span>
                  </div>
                </div>
              </>
            )}
          </>
        ) : null}
      </div>

      {/* Refresh controls */}
      <div className="p-4 border-t border-slate-200">
        <AnimatePresence mode="wait">
          {refreshState === 'done' ? (
            <motion.div
              key="done"
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0 }}
              className="flex items-center gap-2 text-green-700 text-sm justify-center py-1"
              data-testid="refresh-done"
            >
              <CheckCircle className="w-4 h-4" />
              Status refreshed
            </motion.div>
          ) : refreshState === 'error' ? (
            <motion.div
              key="error"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="flex items-center gap-2 text-red-600 text-sm justify-center py-1"
              data-testid="refresh-error"
            >
              <AlertCircle className="w-4 h-4" />
              Refresh failed
            </motion.div>
          ) : (
            <motion.div key="button" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
              <Button
                variant="outline"
                size="sm"
                className="w-full"
                onClick={triggerRefresh}
                disabled={isRefreshing}
                data-testid="refresh-button"
                aria-label="Refresh knowledge base status"
              >
                <RefreshCw className={cn('w-3.5 h-3.5 mr-1.5', isRefreshing && 'animate-spin')} />
                {isRefreshing ? 'Refreshing…' : 'Refresh Status'}
              </Button>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </aside>
  )
}

function StatRow({
  icon,
  label,
  value,
}: {
  icon?: React.ReactNode
  label: string
  value: React.ReactNode
}) {
  return (
    <div className="flex items-center justify-between gap-2 text-sm">
      <span className="flex items-center gap-1 text-slate-500 text-xs shrink-0">
        {icon}
        {label}
      </span>
      <span className="text-right">{value}</span>
    </div>
  )
}
