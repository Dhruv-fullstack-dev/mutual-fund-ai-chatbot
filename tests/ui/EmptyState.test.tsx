// @vitest-environment happy-dom
import { describe, it, expect, vi } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import { EmptyState } from '@/components/states/EmptyState'

describe('EmptyState', () => {
  it('renders the heading', () => {
    render(<EmptyState onQuestionClick={vi.fn()} />)
    expect(screen.getByText('Mutual Fund Research Assistant')).toBeInTheDocument()
  })

  it('renders starter question buttons', () => {
    render(<EmptyState onQuestionClick={vi.fn()} />)
    const buttons = screen.getAllByRole('button')
    expect(buttons.length).toBeGreaterThan(0)
  })

  it('calls onQuestionClick with the question text when clicked', () => {
    const onClick = vi.fn()
    render(<EmptyState onQuestionClick={onClick} />)
    const firstButton = screen.getAllByRole('button')[0]
    fireEvent.click(firstButton)
    expect(onClick).toHaveBeenCalledTimes(1)
    expect(typeof onClick.mock.calls[0][0]).toBe('string')
    expect(onClick.mock.calls[0][0].length).toBeGreaterThan(0)
  })

  it('shows educational disclaimer', () => {
    render(<EmptyState onQuestionClick={vi.fn()} />)
    expect(screen.getByText(/educational purposes only/i)).toBeInTheDocument()
  })

  it('renders with data-testid', () => {
    render(<EmptyState onQuestionClick={vi.fn()} />)
    expect(screen.getByTestId('empty-state')).toBeInTheDocument()
  })
})
