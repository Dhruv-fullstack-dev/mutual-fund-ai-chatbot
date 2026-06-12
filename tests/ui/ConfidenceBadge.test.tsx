// @vitest-environment happy-dom
import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import { ConfidenceBadge } from '@/components/chat/ConfidenceBadge'

describe('ConfidenceBadge', () => {
  it('renders percentage correctly', () => {
    render(<ConfidenceBadge score={0.85} />)
    expect(screen.getByTestId('confidence-badge')).toHaveTextContent('85%')
  })

  it('shows High confidence for score >= 0.8', () => {
    render(<ConfidenceBadge score={0.9} />)
    expect(screen.getByTestId('confidence-badge')).toHaveTextContent('High confidence')
  })

  it('shows Medium confidence for score 0.6–0.79', () => {
    render(<ConfidenceBadge score={0.7} />)
    expect(screen.getByTestId('confidence-badge')).toHaveTextContent('Medium confidence')
  })

  it('shows Low confidence for score 0.4–0.59', () => {
    render(<ConfidenceBadge score={0.5} />)
    expect(screen.getByTestId('confidence-badge')).toHaveTextContent('Low confidence')
  })

  it('shows Very low confidence for score < 0.4', () => {
    render(<ConfidenceBadge score={0.2} />)
    expect(screen.getByTestId('confidence-badge')).toHaveTextContent('Very low confidence')
  })

  it('has accessible aria-label with percentage and label', () => {
    render(<ConfidenceBadge score={0.75} />)
    const badge = screen.getByTestId('confidence-badge')
    expect(badge).toHaveAttribute('aria-label', 'Medium confidence: 75%')
  })

  it('rounds percentage display', () => {
    render(<ConfidenceBadge score={0.856} />)
    expect(screen.getByTestId('confidence-badge')).toHaveTextContent('86%')
  })
})
