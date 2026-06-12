// @vitest-environment happy-dom
import { describe, it, expect, vi } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import { SuggestedQuestions } from '@/components/chat/SuggestedQuestions'

const QUESTIONS = ['What is the expense ratio?', 'Who is the fund manager?']

describe('SuggestedQuestions', () => {
  it('renders all questions', () => {
    render(<SuggestedQuestions questions={QUESTIONS} onSelect={vi.fn()} />)
    QUESTIONS.forEach((q) => expect(screen.getByText(q)).toBeInTheDocument())
  })

  it('calls onSelect with the question when clicked', () => {
    const onSelect = vi.fn()
    render(<SuggestedQuestions questions={QUESTIONS} onSelect={onSelect} />)
    fireEvent.click(screen.getByText(QUESTIONS[0]))
    expect(onSelect).toHaveBeenCalledWith(QUESTIONS[0])
    expect(onSelect).toHaveBeenCalledTimes(1)
  })

  it('renders nothing when questions array is empty', () => {
    const { container } = render(<SuggestedQuestions questions={[]} onSelect={vi.fn()} />)
    expect(container.firstChild).toBeNull()
  })

  it('renders the correct number of buttons', () => {
    render(<SuggestedQuestions questions={QUESTIONS} onSelect={vi.fn()} />)
    const buttons = screen.getAllByRole('button')
    expect(buttons).toHaveLength(QUESTIONS.length)
  })

  it('each button has aria-label starting with "Ask:"', () => {
    render(<SuggestedQuestions questions={QUESTIONS} onSelect={vi.fn()} />)
    const buttons = screen.getAllByRole('button')
    buttons.forEach((btn) => {
      expect(btn).toHaveAttribute('aria-label', expect.stringMatching(/^Ask:/))
    })
  })

  it('renders the section container with data-testid', () => {
    render(<SuggestedQuestions questions={QUESTIONS} onSelect={vi.fn()} />)
    expect(screen.getByTestId('suggested-questions')).toBeInTheDocument()
  })
})
