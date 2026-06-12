// @vitest-environment happy-dom
import { describe, it, expect, vi } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import { ErrorState } from '@/components/states/ErrorState'

describe('ErrorState', () => {
  it('renders with data-testid', () => {
    render(<ErrorState />)
    expect(screen.getByTestId('error-state')).toBeInTheDocument()
  })

  it('renders default message when none provided', () => {
    render(<ErrorState />)
    expect(screen.getByText(/something went wrong/i)).toBeInTheDocument()
  })

  it('renders custom message', () => {
    render(<ErrorState message="Rate limit exceeded." />)
    expect(screen.getByText('Rate limit exceeded.')).toBeInTheDocument()
  })

  it('renders retry button when onRetry is provided', () => {
    render(<ErrorState onRetry={vi.fn()} />)
    expect(screen.getByRole('button', { name: /try again/i })).toBeInTheDocument()
  })

  it('does not render retry button without onRetry', () => {
    render(<ErrorState />)
    expect(screen.queryByRole('button', { name: /try again/i })).toBeNull()
  })

  it('calls onRetry when retry button is clicked', () => {
    const onRetry = vi.fn()
    render(<ErrorState onRetry={onRetry} />)
    fireEvent.click(screen.getByRole('button', { name: /try again/i }))
    expect(onRetry).toHaveBeenCalledTimes(1)
  })

  it('shows "Error" heading', () => {
    render(<ErrorState />)
    expect(screen.getByText('Error')).toBeInTheDocument()
  })
})
