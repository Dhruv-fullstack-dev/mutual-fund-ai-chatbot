import type { BrowserContext } from 'playwright'
import { fetchPageHtml } from '../base-scraper'
import { extractValueResearch } from './extractor'
import type { RawFundData } from '../../types/scraper'
import { sha256 } from '../../hash'
import { logger } from '../../logger'

const SCRAPE_DELAY_MS = Number(process.env.SCRAPE_DELAY_MS ?? 1500)

async function sleep(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms))
}

export async function scrapeValueResearchFund(
  context: BrowserContext,
  url: string,
): Promise<RawFundData> {
  logger.info('Scraping Value Research fund', { url })

  await sleep(SCRAPE_DELAY_MS)

  const { html, status } = await fetchPageHtml(context, url, 2500)

  const extracted = extractValueResearch(html)
  const content_hash = sha256(html)

  logger.info('Value Research fund scraped', {
    url,
    status,
    fund_name: extracted.fund_name,
  })

  return {
    url,
    source_name: 'value_research',
    scraped_at: new Date().toISOString(),
    content_hash,
    http_status: status,
    extracted,
  }
}
