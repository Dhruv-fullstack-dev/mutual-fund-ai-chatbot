// @vitest-environment happy-dom
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { ChatInput } from '@/components/chat/ChatInput'

describe('ChatInput', () => {
  const onSubmit = vi.fn()

  beforeEach(() => {
    onSubmit.mockClear()
  })

  it('renders the textarea', () => {
    render(<ChatInput onSubmit={onSubmit} isPending={false} />)
    expect(screen.getByTestId('chat-textarea')).toBeInTheDocument()
  })

  it('renders the send button', () => {
    render(<ChatInput onSubmit={onSubmit} isPending={false} />)
    expect(screen.getByTestId('send-button')).toBeInTheDocument()
  })

  it('send button is disabled when query is empty', () => {
    render(<ChatInput onSubmit={onSubmit} isPending={false} />)
    expect(screen.getByTestId('send-button')).toBeDisabled()
  })

  it('send button is enabled after typing', async () => {
    render(<ChatInput onSubmit={onSubmit} isPending={false} />)
    const textarea = screen.getByTestId('chat-textarea')
    await userEvent.type(textarea, 'Hello')
    expect(screen.getByTestId('send-button')).not.toBeDisabled()
  })

  it('submits on Enter key press', async () => {
    render(<ChatInput onSubmit={onSubmit} isPending={false} />)
    const textarea = screen.getByTestId('chat-textarea')
    await userEvent.type(textarea, 'Test question')
    fireEvent.keyDown(textarea, { key: 'Enter', shiftKey: false })
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1))
    expect(onSubmit).toHaveBeenCalledWith(
      expect.objectContaining({ query: 'Test question', response_mode: 'short' }),
    )
  })

  it('does not submit on Shift+Enter', async () => {
    render(<ChatInput onSubmit={onSubmit} isPending={false} />)
    const textarea = screen.getByTestId('chat-textarea')
    await userEvent.type(textarea, 'Hello')
    fireEvent.keyDown(textarea, { key: 'Enter', shiftKey: true })
    expect(onSubmit).not.toHaveBeenCalled()
  })

  it('shows validation error for empty submission', async () => {
    render(<ChatInput onSubmit={onSubmit} isPending={false} />)
    const form = screen.getByTestId('chat-input-form')
    fireEvent.submit(form)
    await waitFor(() => {
      expect(screen.getByRole('alert')).toBeInTheDocument()
    })
    expect(onSubmit).not.toHaveBeenCalled()
  })

  it('disables inputs while pending', () => {
    render(<ChatInput onSubmit={onSubmit} isPending={true} />)
    expect(screen.getByTestId('chat-textarea')).toBeDisabled()
    expect(screen.getByTestId('send-button')).toBeDisabled()
  })

  it('toggles to detailed mode when clicking Detailed button', async () => {
    render(<ChatInput onSubmit={onSubmit} isPending={false} />)
    const detailedBtn = screen.getByTestId('mode-detailed')
    await userEvent.click(detailedBtn)
    expect(detailedBtn).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByTestId('mode-short')).toHaveAttribute('aria-pressed', 'false')
  })

  it('renders character count', async () => {
    render(<ChatInput onSubmit={onSubmit} isPending={false} />)
    expect(screen.getByText(/0\/1000 characters/)).toBeInTheDocument()
    await userEvent.type(screen.getByTestId('chat-textarea'), 'Hi')
    expect(screen.getByText(/2\/1000 characters/)).toBeInTheDocument()
  })

  it('populates textarea with initialQuery', async () => {
    render(
      <ChatInput onSubmit={onSubmit} isPending={false} initialQuery="What is NAV?" />,
    )
    await waitFor(() => {
      expect(screen.getByTestId('chat-textarea')).toHaveValue('What is NAV?')
    })
  })
})
