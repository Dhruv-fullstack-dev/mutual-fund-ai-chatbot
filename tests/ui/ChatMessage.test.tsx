// @vitest-environment happy-dom
import { describe, it, expect, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import { ChatMessage } from '@/components/chat/ChatMessage'
import type { UserMessage, AssistantMessage } from '@/lib/types/ui'

const mockUserMessage: UserMessage = {
  id: 'u1',
  role: 'user',
  content: 'What is the NAV of SBI Bluechip?',
  response_mode: 'short',
  timestamp: new Date('2026-01-15T10:00:00'),
}

const mockAssistantMessage: AssistantMessage = {
  id: 'a1',
  role: 'assistant',
  content: 'The NAV is ₹50.25.',
  response: {
    answer: 'The NAV is ₹50.25.',
    citations: [
      {
        fund_name: 'SBI Bluechip Fund',
        source_name: 'value_research',
        source_url: 'https://example.com',
        section_name: 'fund_overview',
        last_scraped_date: '2026-01-15',
      },
    ],
    confidence_score: 0.85,
    response_mode: 'short',
    query_type: 'mutual_fund_query',
    insufficient_context: false,
    is_refusal: false,
    token_usage: null,
  },
  timestamp: new Date('2026-01-15T10:00:01'),
}

describe('ChatMessage — user', () => {
  it('renders user message content', () => {
    render(<ChatMessage message={mockUserMessage} onSuggestedQuestion={vi.fn()} />)
    expect(screen.getByTestId('user-message')).toBeInTheDocument()
    expect(screen.getByText('What is the NAV of SBI Bluechip?')).toBeInTheDocument()
  })

  it('renders the response mode badge', () => {
    render(<ChatMessage message={mockUserMessage} onSuggestedQuestion={vi.fn()} />)
    expect(screen.getByText('short')).toBeInTheDocument()
  })
})

describe('ChatMessage — assistant', () => {
  it('renders assistant message content', () => {
    render(<ChatMessage message={mockAssistantMessage} onSuggestedQuestion={vi.fn()} />)
    expect(screen.getByTestId('assistant-message')).toBeInTheDocument()
    expect(screen.getByTestId('answer-content')).toBeInTheDocument()
  })

  it('renders confidence badge', () => {
    render(<ChatMessage message={mockAssistantMessage} onSuggestedQuestion={vi.fn()} />)
    expect(screen.getByTestId('confidence-badge')).toBeInTheDocument()
  })

  it('renders citations section', () => {
    render(<ChatMessage message={mockAssistantMessage} onSuggestedQuestion={vi.fn()} />)
    expect(screen.getByTestId('citations-section')).toBeInTheDocument()
  })

  it('renders one citation card per citation', () => {
    render(<ChatMessage message={mockAssistantMessage} onSuggestedQuestion={vi.fn()} />)
    expect(screen.getAllByTestId('citation-card')).toHaveLength(1)
  })

  it('shows Out of scope badge for refusals', () => {
    const refusalMessage: AssistantMessage = {
      ...mockAssistantMessage,
      response: {
        ...mockAssistantMessage.response,
        is_refusal: true,
        citations: [],
        confidence_score: 0,
      },
    }
    render(<ChatMessage message={refusalMessage} onSuggestedQuestion={vi.fn()} />)
    expect(screen.getByText('Out of scope')).toBeInTheDocument()
  })

  it('shows Limited data badge for insufficient context', () => {
    const insufficientMessage: AssistantMessage = {
      ...mockAssistantMessage,
      response: {
        ...mockAssistantMessage.response,
        insufficient_context: true,
        is_refusal: false,
        confidence_score: 0.2,
      },
    }
    render(<ChatMessage message={insufficientMessage} onSuggestedQuestion={vi.fn()} />)
    expect(screen.getByText('Limited data')).toBeInTheDocument()
  })

  it('does not render confidence badge for refusals', () => {
    const refusalMessage: AssistantMessage = {
      ...mockAssistantMessage,
      response: {
        ...mockAssistantMessage.response,
        is_refusal: true,
        citations: [],
        confidence_score: 0,
      },
    }
    render(<ChatMessage message={refusalMessage} onSuggestedQuestion={vi.fn()} />)
    expect(screen.queryByTestId('confidence-badge')).toBeNull()
  })
})
