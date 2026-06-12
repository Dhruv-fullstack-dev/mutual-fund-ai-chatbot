// @vitest-environment happy-dom
import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import { CitationCard } from '@/components/chat/CitationCard'

const mockCitation = {
  fund_name: 'SBI Bluechip Fund',
  source_name: 'value_research',
  source_url: 'https://www.valueresearchonline.com/funds/11692',
  section_name: 'fund_overview',
  last_scraped_date: '2026-01-15',
}

describe('CitationCard', () => {
  it('renders fund name', () => {
    render(<CitationCard citation={mockCitation} index={0} />)
    expect(screen.getByText('SBI Bluechip Fund')).toBeInTheDocument()
  })

  it('renders formatted source name', () => {
    render(<CitationCard citation={mockCitation} index={0} />)
    expect(screen.getByText('Value Research')).toBeInTheDocument()
  })

  it('renders morningstar source correctly', () => {
    const citation = { ...mockCitation, source_name: 'morningstar' }
    render(<CitationCard citation={citation} index={0} />)
    expect(screen.getByText('Morningstar India')).toBeInTheDocument()
  })

  it('renders section name formatted', () => {
    render(<CitationCard citation={mockCitation} index={0} />)
    expect(screen.getByText('Fund Overview')).toBeInTheDocument()
  })

  it('renders citation index number', () => {
    render(<CitationCard citation={mockCitation} index={2} />)
    expect(screen.getByText('3')).toBeInTheDocument()
  })

  it('has correct href link', () => {
    render(<CitationCard citation={mockCitation} index={0} />)
    const link = screen.getByRole('link')
    expect(link).toHaveAttribute('href', mockCitation.source_url)
  })

  it('opens link in new tab', () => {
    render(<CitationCard citation={mockCitation} index={0} />)
    const link = screen.getByRole('link')
    expect(link).toHaveAttribute('target', '_blank')
    expect(link).toHaveAttribute('rel', 'noopener noreferrer')
  })

  it('shows scraped date', () => {
    render(<CitationCard citation={mockCitation} index={0} />)
    expect(screen.getByText('2026-01-15')).toBeInTheDocument()
  })

  it('has accessible label', () => {
    render(<CitationCard citation={mockCitation} index={0} />)
    const link = screen.getByRole('link')
    expect(link).toHaveAttribute('aria-label', expect.stringContaining('SBI Bluechip Fund'))
  })
})
