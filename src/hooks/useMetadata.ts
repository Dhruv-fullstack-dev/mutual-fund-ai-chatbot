'use client'

import { useQuery } from '@tanstack/react-query'
import type { MetadataResponse } from '@/lib/types/ui'

async function fetchMetadata(): Promise<MetadataResponse> {
  const res = await fetch('/api/metadata')
  if (!res.ok) throw new Error(`Metadata fetch failed: ${res.status}`)
  return res.json() as Promise<MetadataResponse>
}

export function useMetadata() {
  return useQuery<MetadataResponse, Error>({
    queryKey: ['metadata'],
    queryFn: fetchMetadata,
    staleTime: 30_000,
    refetchInterval: 60_000,
  })
}
