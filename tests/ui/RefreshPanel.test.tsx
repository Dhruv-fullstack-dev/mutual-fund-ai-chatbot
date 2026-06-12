// @vitest-environment happy-dom
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { RefreshPanel } from '@/components/panels/RefreshPanel'

vi.mock('@/hooks/useMetadata', () => ({
  useMetadata: () => ({
    isLoading: false,
    error: null,
    data: {
      collection: 'mutual_funds',
      collection_exists: true,
      points_count: 1234,
      vectors_count: 1234,
      collection_status: 'green',
      model: { embedding: 'text-embedding-004', generation: 'gemini-2.5-flash', embedding_dimensions: 768 },
      sources: ['value_research', 'morningstar'],
      timestamp: '2026-01-15T10:00:00Z',
    },
  }),
}))

vi.mock('@/hooks/useRefreshStatus', () => {
  const triggerRefresh = vi.fn()
  return {
    useRefreshStatus: () => ({
      isLoading: false,
      error: null,
      data: { collection: 'mutual_funds', status: 'green', vectors_count: 1234, points_count: 1234, timestamp: '2026-01-15T10:00:00Z' },
      refreshState: 'idle',
      triggerRefresh,
      isRefreshing: false,
    }),
    __triggerRefresh: triggerRefresh,
  }
})

function wrapper({ children }: { children: React.ReactNode }) {
  return (
    <QueryClientProvider client={new QueryClient()}>
      {children}
    </QueryClientProvider>
  )
}

describe('RefreshPanel', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('renders the panel with testid', () => {
    render(<RefreshPanel />, { wrapper })
    expect(screen.getByTestId('refresh-panel')).toBeInTheDocument()
  })

  it('renders Knowledge Base heading', () => {
    render(<RefreshPanel />, { wrapper })
    expect(screen.getByText('Knowledge Base')).toBeInTheDocument()
  })

  it('renders point count from metadata', () => {
    render(<RefreshPanel />, { wrapper })
    expect(screen.getAllByText('1,234').length).toBeGreaterThanOrEqual(1)
  })

  it('renders model names', () => {
    render(<RefreshPanel />, { wrapper })
    expect(screen.getByText('text-embedding-004')).toBeInTheDocument()
    expect(screen.getByText('gemini-2.5-flash')).toBeInTheDocument()
  })

  it('renders source badges', () => {
    render(<RefreshPanel />, { wrapper })
    expect(screen.getByText('Value Research')).toBeInTheDocument()
    expect(screen.getByText('Morningstar India')).toBeInTheDocument()
  })

  it('renders the Refresh Status button', () => {
    render(<RefreshPanel />, { wrapper })
    expect(screen.getByTestId('refresh-button')).toBeInTheDocument()
  })

  it('refresh button is accessible', () => {
    render(<RefreshPanel />, { wrapper })
    const btn = screen.getByTestId('refresh-button')
    expect(btn).toHaveAttribute('aria-label', 'Refresh knowledge base status')
  })

  it('calls triggerRefresh when refresh button is clicked', async () => {
    const { __triggerRefresh } = await import('@/hooks/useRefreshStatus') as unknown as { __triggerRefresh: ReturnType<typeof vi.fn> }
    render(<RefreshPanel />, { wrapper })
    fireEvent.click(screen.getByTestId('refresh-button'))
    await waitFor(() => expect(__triggerRefresh).toHaveBeenCalledTimes(1))
  })
})
