'use client'

import { useState, useCallback, useRef, useEffect } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import type { RefreshStatusResponse, RefreshState } from '@/lib/types/ui'

async function fetchRefreshStatus(): Promise<RefreshStatusResponse> {
  const res = await fetch('/api/refresh-status')
  if (!res.ok) throw new Error(`Refresh status fetch failed: ${res.status}`)
  return res.json() as Promise<RefreshStatusResponse>
}

export function useRefreshStatus() {
  const queryClient = useQueryClient()
  const [refreshState, setRefreshState] = useState<RefreshState>('idle')
  const refreshTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  const query = useQuery<RefreshStatusResponse, Error>({
    queryKey: ['refresh-status'],
    queryFn: fetchRefreshStatus,
    staleTime: 30_000,
  })

  useEffect(() => {
    return () => {
      if (refreshTimerRef.current) clearTimeout(refreshTimerRef.current)
    }
  }, [])

  const triggerRefresh = useCallback(async () => {
    if (refreshState === 'refreshing') return

    setRefreshState('refreshing')

    if (refreshTimerRef.current) {
      clearTimeout(refreshTimerRef.current)
    }

    try {
      await queryClient.invalidateQueries({ queryKey: ['refresh-status'] })
      await queryClient.invalidateQueries({ queryKey: ['metadata'] })

      refreshTimerRef.current = setTimeout(() => {
        setRefreshState('done')

        refreshTimerRef.current = setTimeout(() => {
          setRefreshState('idle')
        }, 3000)
      }, 1500)
    } catch {
      setRefreshState('error')
      refreshTimerRef.current = setTimeout(() => {
        setRefreshState('idle')
      }, 3000)
    }
  }, [refreshState, queryClient])

  return {
    ...query,
    refreshState,
    triggerRefresh,
    isRefreshing: refreshState === 'refreshing',
  }
}
