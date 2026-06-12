import type { SourceName } from './canonical'

export interface UrlRegistryEntry {
  url: string
  source_name: SourceName
  fund_name_hint: string | null
  discovered_at: string
  last_scraped_at: string | null
  last_content_hash: string | null
  status: 'active' | 'pending' | 'failed' | 'removed'
  scrape_count: number
  error_message: string | null
}
