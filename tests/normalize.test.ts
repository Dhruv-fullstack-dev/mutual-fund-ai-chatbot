import { describe, it, expect } from 'vitest'
import { parseAmount, parsePercentage, normalizeDate } from '@/lib/mappers/normalize'

describe('parseAmount', () => {
  it('parses plain integer', () => {
    expect(parseAmount('5000')).toBe(5000)
  })

  it('parses amount with Cr suffix', () => {
    expect(parseAmount('18450 Cr')).toBe(18450)
  })

  it('preserves decimal values — key regression for NAV', () => {
    expect(parseAmount('412.35')).toBe(412.35)
  })

  it('parses AUM with decimal and Cr suffix', () => {
    expect(parseAmount('18450.50 Cr')).toBe(18450.5)
  })

  it('strips rupee symbol', () => {
    expect(parseAmount('₹5000')).toBe(5000)
  })

  it('strips Rs. prefix', () => {
    expect(parseAmount('Rs. 500')).toBe(500)
  })

  it('strips thousands commas', () => {
    expect(parseAmount('18,450')).toBe(18450)
  })

  it('handles ₹ + commas + decimal + Cr', () => {
    expect(parseAmount('₹18,450.50 Cr')).toBe(18450.5)
  })

  it('returns null for empty string', () => {
    expect(parseAmount('')).toBeNull()
  })

  it('returns null for null', () => {
    expect(parseAmount(null)).toBeNull()
  })

  it('returns null for non-numeric text', () => {
    expect(parseAmount('N/A')).toBeNull()
  })

  it('parses minimum SIP amount', () => {
    expect(parseAmount('₹500')).toBe(500)
  })

  it('parses Crore variant', () => {
    expect(parseAmount('1000 Crore')).toBe(1000)
  })
})

describe('parsePercentage', () => {
  it('parses plain percentage', () => {
    expect(parsePercentage('18.5%')).toBe(18.5)
  })

  it('parses negative returns', () => {
    expect(parsePercentage('-5.2%')).toBe(-5.2)
  })

  it('parses integer percentage', () => {
    expect(parsePercentage('10%')).toBe(10)
  })

  it('returns null for null', () => {
    expect(parsePercentage(null)).toBeNull()
  })

  it('returns null for empty string', () => {
    expect(parsePercentage('')).toBeNull()
  })

  it('parses percentage without % symbol', () => {
    expect(parsePercentage('9.50')).toBe(9.5)
  })
})

describe('normalizeDate', () => {
  it('passes ISO date through unchanged', () => {
    expect(normalizeDate('2015-01-01')).toBe('2015-01-01')
  })

  it('parses "Jan 01, 2020" format', () => {
    expect(normalizeDate('Jan 01, 2020')).toBe('2020-01-01')
  })

  it('parses "May 13, 2013" — critical for Morningstar fixture', () => {
    expect(normalizeDate('May 13, 2013')).toBe('2013-05-13')
  })

  it('parses "January 1, 2020" long form', () => {
    expect(normalizeDate('January 1, 2020')).toBe('2020-01-01')
  })

  it('parses DD/MM/YYYY format', () => {
    expect(normalizeDate('01/01/2015')).toBe('2015-01-01')
  })

  it('parses DD-MM-YYYY format', () => {
    expect(normalizeDate('13-05-2013')).toBe('2013-05-13')
  })

  it('returns null for null', () => {
    expect(normalizeDate(null)).toBeNull()
  })

  it('returns null for unrecognized format', () => {
    expect(normalizeDate('not a date')).toBeNull()
  })
})
