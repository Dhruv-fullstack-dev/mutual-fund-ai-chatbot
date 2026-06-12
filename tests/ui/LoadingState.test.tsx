// @vitest-environment happy-dom
import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import { LoadingState } from '@/components/states/LoadingState'

describe('LoadingState', () => {
  it('renders with data-testid', () => {
    render(<LoadingState />)
    expect(screen.getByTestId('loading-state')).toBeInTheDocument()
  })

  it('has correct ARIA role and label', () => {
    render(<LoadingState />)
    const el = screen.getByRole('status')
    expect(el).toHaveAttribute('aria-label', 'Loading response')
  })

  it('renders skeleton elements', () => {
    render(<LoadingState />)
    const skeletons = screen.getByTestId('loading-state').querySelectorAll('.animate-pulse')
    expect(skeletons.length).toBeGreaterThan(0)
  })

  it('shows the "Searching knowledge base" text', () => {
    render(<LoadingState />)
    expect(screen.getByText(/searching knowledge base/i)).toBeInTheDocument()
  })
})
