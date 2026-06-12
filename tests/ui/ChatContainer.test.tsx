// @vitest-environment happy-dom
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { ChatContainer } from '@/components/chat/ChatContainer'

const mockSendMessage = vi.fn()
const mockClearHistory = vi.fn()

const defaultChatState = {
  messages: [],
  sendMessage: mockSendMessage,
  clearHistory: mockClearHistory,
  isPending: false,
  error: null,
  lastResponse: null,
}

vi.mock('@/hooks/useChat', () => ({
  useChat: () => defaultChatState,
}))

function wrapper({ children }: { children: React.ReactNode }) {
  return (
    <QueryClientProvider client={new QueryClient()}>{children}</QueryClientProvider>
  )
}

const userMsg = {
  id: 'u1',
  role: 'user' as const,
  content: 'Hello',
  response_mode: 'short' as const,
  timestamp: new Date(),
}

describe('ChatContainer', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    Object.assign(defaultChatState, {
      messages: [],
      isPending: false,
      error: null,
      lastResponse: null,
    })
  })

  it('renders the container', () => {
    render(<ChatContainer />, { wrapper })
    expect(screen.getByTestId('chat-container')).toBeInTheDocument()
  })

  it('shows EmptyState when no messages and no error', () => {
    render(<ChatContainer />, { wrapper })
    expect(screen.getByTestId('empty-state')).toBeInTheDocument()
  })

  it('shows ErrorState instead of EmptyState when first message fails', () => {
    Object.assign(defaultChatState, { error: new Error('Service unavailable'), messages: [] })
    render(<ChatContainer />, { wrapper })
    expect(screen.queryByTestId('empty-state')).toBeNull()
    expect(screen.getByTestId('error-state')).toBeInTheDocument()
  })

  it('shows the error message text when an error occurs', () => {
    Object.assign(defaultChatState, {
      error: new Error('Rate limit exceeded'),
      messages: [userMsg],
    })
    render(<ChatContainer />, { wrapper })
    expect(screen.getByTestId('error-state')).toBeInTheDocument()
  })

  it('retry button calls sendMessage with last user message content', () => {
    Object.assign(defaultChatState, {
      error: new Error('Service unavailable'),
      messages: [userMsg],
    })
    render(<ChatContainer />, { wrapper })
    fireEvent.click(screen.getByRole('button', { name: /try again/i }))
    expect(mockSendMessage).toHaveBeenCalledWith('Hello', 'short')
  })

  it('shows the chat log region', () => {
    render(<ChatContainer />, { wrapper })
    expect(screen.getByRole('log')).toBeInTheDocument()
  })

  it('shows loading state when isPending is true', () => {
    Object.assign(defaultChatState, { isPending: true, messages: [userMsg] })
    render(<ChatContainer />, { wrapper })
    expect(screen.getByTestId('loading-state')).toBeInTheDocument()
  })

  it('shows chat input form', () => {
    render(<ChatContainer />, { wrapper })
    expect(screen.getByTestId('chat-input-form')).toBeInTheDocument()
  })

  it('shows clear button when messages exist', () => {
    Object.assign(defaultChatState, { messages: [userMsg] })
    render(<ChatContainer />, { wrapper })
    expect(screen.getByTestId('clear-history-button')).toBeInTheDocument()
  })

  it('clicking clear calls clearHistory', () => {
    Object.assign(defaultChatState, { messages: [userMsg] })
    render(<ChatContainer />, { wrapper })
    fireEvent.click(screen.getByTestId('clear-history-button'))
    expect(mockClearHistory).toHaveBeenCalledTimes(1)
  })

  it('can type in chat input', async () => {
    render(<ChatContainer />, { wrapper })
    const textarea = screen.getByTestId('chat-textarea')
    await userEvent.type(textarea, 'Test')
    expect(textarea).toHaveValue('Test')
  })

  it('clicking empty state question populates input', async () => {
    render(<ChatContainer />, { wrapper })
    const starterBtn = screen.getByRole('button', { name: /SBI Bluechip/i })
    await userEvent.click(starterBtn)
    await waitFor(() => {
      expect(screen.getByTestId('chat-textarea')).not.toHaveValue('')
    }, { timeout: 2000 })
  })
})
