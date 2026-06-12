import type { BrowserContext } from 'playwright'
import { fetchPageHtml } from '../base-scraper'
import { extractMorningstar } from './extractor'
import type { RawFundData } from '../../types/scraper'
import { sha256 } from '../../hash'
import { logger } from '../../logger'

const SCRAPE_DELAY_MS = Number(process.env.SCRAPE_DELAY_MS ?? 2000)

async function sleep(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms))
}

export async function scrapeMorningstarFund(
  context: BrowserContext,
  url: string,
): Promise<RawFundData> {
  logger.info('Scraping Morningstar fund', { url })

  await sleep(SCRAPE_DELAY_MS)

  const { html, status } = await fetchPageHtml(context, url, 3000)

  const extracted = extractMorningstar(html)
  const content_hash = sha256(html)

  logger.info('Morningstar fund scraped', {
    url,
    status,
    fund_name: extracted.fund_name,
  })

  return {
    url,
    source_name: 'morningstar',
    scraped_at: new Date().toISOString(),
    content_hash,
    http_status: status,
    extracted,
  }
}
