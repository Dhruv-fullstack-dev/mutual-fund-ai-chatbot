import type { TopHolding, SectorAllocation, AssetAllocation, FaqItem } from '../types/canonical'
import type { RawHolding, RawSectorAllocation, RawFaqItem } from '../types/scraper'

export function parsePercentage(text: string | null): number | null {
  if (!text) return null
  const m = text.match(/(-?\d+(?:\.\d+)?)/)
  return m ? parseFloat(m[1]) : null
}

export function parseAmount(text: string | null): number | null {
  if (!text) return null
  // Strip currency symbols, thousands commas, whitespace, and Cr/Crore suffix
  // Note: do NOT strip periods — they are decimal separators
  const cleaned = text
    .replace(/₹/g, '')
    .replace(/Rs\.?/gi, '')
    .replace(/,/g, '')
    .replace(/\s/g, '')
    .replace(/Cr(ore)?$/i, '')
  const val = parseFloat(cleaned)
  return isNaN(val) ? null : val
}

export function normalizeDate(text: string | null): string | null {
  if (!text) return null
  // Try ISO format first
  if (/^\d{4}-\d{2}-\d{2}$/.test(text)) return text

  // "Jan 01, 2020" or "January 1, 2020"
  const monthNames: Record<string, string> = {
    january: '01', february: '02', march: '03', april: '04',
    may: '05', june: '06', july: '07', august: '08',
    september: '09', october: '10', november: '11', december: '12',
    jan: '01', feb: '02', mar: '03', apr: '04',
    jun: '06', jul: '07', aug: '08', sep: '09', oct: '10', nov: '11', dec: '12',
  }

  const m = text.match(/(\w+)\s+(\d{1,2}),?\s+(\d{4})/)
  if (m) {
    const month = monthNames[m[1].toLowerCase()]
    if (month) {
      const day = m[2].padStart(2, '0')
      return `${m[3]}-${month}-${day}`
    }
  }

  // "01/01/2020" or "01-01-2020"
  const dmy = text.match(/(\d{2})[-\/](\d{2})[-\/](\d{4})/)
  if (dmy) return `${dmy[3]}-${dmy[2]}-${dmy[1]}`

  return null
}

export function normalizeHoldings(raw: RawHolding[]): TopHolding[] {
  return raw
    .map(h => ({
      name: h.name,
      percentage: parsePercentage(h.percentage_text),
      sector: h.sector,
    }))
    .filter(h => h.name.length > 0)
}

export function normalizeSectorAllocation(raw: RawSectorAllocation[]): SectorAllocation[] {
  return raw
    .map(s => ({
      sector: s.sector,
      percentage: parsePercentage(s.percentage_text),
    }))
    .filter(s => s.sector.length > 0)
}

export function normalizeAssetAllocation(raw: {
  equity_text: string | null
  debt_text: string | null
  cash_text: string | null
  other_text: string | null
}): AssetAllocation {
  return {
    equity: parsePercentage(raw.equity_text),
    debt: parsePercentage(raw.debt_text),
    cash: parsePercentage(raw.cash_text),
    other: parsePercentage(raw.other_text),
  }
}

export function normalizeFaq(raw: RawFaqItem[]): FaqItem[] {
  return raw.filter(f => f.question.trim().length > 0 && f.answer.trim().length > 0)
}
