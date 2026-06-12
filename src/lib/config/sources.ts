import type { SourceName } from '../types/canonical'

export interface SourceConfig {
  source_name: SourceName
  source_priority: number
  listing_urls: string[]
  fund_url_pattern: RegExp
  base_url: string
  scrape_delay_ms: number
  max_pages: number
}

export const SOURCES: SourceConfig[] = [
  {
    source_name: 'value_research',
    source_priority: 1,
    listing_urls: [
      'https://www.valueresearchonline.com/funds/best-mutual-funds/',
    ],
    fund_url_pattern: /^https:\/\/www\.valueresearchonline\.com\/funds\/\d+\/[a-z0-9\-]+\/?$/,
    base_url: 'https://www.valueresearchonline.com',
    scrape_delay_ms: 1500,
    max_pages: 1,
  },
  {
    source_name: 'morningstar',
    source_priority: 2,
    listing_urls: [
      'https://www.morningstar.in/funds.aspx',
    ],
    fund_url_pattern: /^https:\/\/www\.morningstar\.in\/mutualfunds\/[a-z0-9]+\/[a-z0-9\-]+\/overview\.aspx$/,
    base_url: 'https://www.morningstar.in',
    scrape_delay_ms: 2000,
    max_pages: 10,
  },
]

export function getSourceConfig(sourceName: SourceName): SourceConfig {
  const config = SOURCES.find(s => s.source_name === sourceName)
  if (!config) throw new Error(`No config for source: ${sourceName}`)
  return config
}
