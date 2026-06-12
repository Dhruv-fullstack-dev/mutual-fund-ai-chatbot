import type { Browser, Page } from 'playwright'
import type { SourceConfig } from '../config/sources'
import type { DiscoveredUrl } from '../types/scraper'
import type { UrlRegistryEntry } from '../types/registry'
import { UrlRegistry } from './url-registry'
import { logger } from '../logger'

async function sleep(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms))
}

async function discoverValueResearch(
  page: Page,
  config: SourceConfig,
): Promise<DiscoveredUrl[]> {
  const discovered: DiscoveredUrl[] = []

  for (const listingUrl of config.listing_urls) {
    logger.info('Discovering from Value Research listing', { url: listingUrl })
    await page.goto(listingUrl, { waitUntil: 'domcontentloaded', timeout: 30000 })
    await sleep(2000)

    const links = await page.evaluate((_baseUrl: string) => {
      const anchors = Array.from(document.querySelectorAll('a[href]'))
      return anchors
        .map(a => {
          const href = (a as HTMLAnchorElement).href
          const text = (a as HTMLAnchorElement).textContent?.trim() ?? null
          return { href, text }
        })
        .filter(({ href }) => {
          try {
            const url = new URL(href)
            return (
              url.hostname.includes('valueresearchonline.com') &&
              /\/funds\/\d+\/[a-z0-9\-]+\/?$/.test(url.pathname)
            )
          } catch {
            return false
          }
        })
    }, config.base_url)

    for (const { href, text } of links) {
      const normalized = href.replace(/\/$/, '') + '/'
      if (config.fund_url_pattern.test(normalized)) {
        discovered.push({ url: normalized, fund_name_hint: text })
      }
    }

    logger.info('Value Research discovery complete', {
      listing: listingUrl,
      found: discovered.length,
    })
  }

  return discovered
}

async function discoverMorningstar(
  page: Page,
  config: SourceConfig,
): Promise<DiscoveredUrl[]> {
  const discovered: DiscoveredUrl[] = []

  for (const listingUrl of config.listing_urls) {
    logger.info('Discovering Morningstar AMC list', { url: listingUrl })
    await page.goto(listingUrl, { waitUntil: 'domcontentloaded', timeout: 30000 })
    await sleep(2000)

    // Step 1: collect AMC fund-family pages
    const amcLinks = await page.evaluate((_baseUrl: string) => {
      const anchors = Array.from(document.querySelectorAll('a[href]'))
      return anchors
        .map(a => (a as HTMLAnchorElement).href)
        .filter(href => {
          try {
            const url = new URL(href)
            return (
              url.hostname.includes('morningstar.in') &&
              /^\/funds\/[a-z]+\.aspx$/.test(url.pathname)
            )
          } catch {
            return false
          }
        })
    }, config.base_url)

    logger.info('Morningstar AMC pages found', { count: amcLinks.length })

    // Step 2: visit each AMC page and collect individual fund links
    for (const amcUrl of amcLinks.slice(0, config.max_pages)) {
      await page.goto(amcUrl, { waitUntil: 'domcontentloaded', timeout: 30000 })
      await sleep(1500)

      const fundLinks = await page.evaluate(() => {
        const anchors = Array.from(document.querySelectorAll('a[href]'))
        return anchors.map(a => {
          const href = (a as HTMLAnchorElement).href
          const text = (a as HTMLAnchorElement).textContent?.trim() ?? null
          return { href, text }
        })
      })

      for (const { href, text } of fundLinks) {
        if (config.fund_url_pattern.test(href)) {
          discovered.push({ url: href, fund_name_hint: text })
        }
      }
    }

    logger.info('Morningstar discovery complete', { found: discovered.length })
  }

  return discovered
}

export async function discoverFundUrls(
  browser: Browser,
  config: SourceConfig,
): Promise<DiscoveredUrl[]> {
  const page = await browser.newPage()

  // Reduce bot detection surface
  await page.setExtraHTTPHeaders({ 'Accept-Language': 'en-IN,en;q=0.9' })
  await page.setViewportSize({ width: 1280, height: 900 })

  try {
    const raw = config.source_name === 'value_research'
      ? await discoverValueResearch(page, config)
      : await discoverMorningstar(page, config)

    // Deduplicate by URL (same fund may appear on multiple listing/AMC pages)
    const seen = new Set<string>()
    return raw.filter(d => {
      if (seen.has(d.url)) return false
      seen.add(d.url)
      return true
    })
  } finally {
    await page.close()
  }
}

export async function syncRegistryWithDiscovery(
  registry: UrlRegistry,
  discovered: DiscoveredUrl[],
  sourceName: 'value_research' | 'morningstar',
): Promise<{ added: number; alreadyKnown: number; markedRemoved: number }> {
  const discoveredUrls = new Set(discovered.map(d => d.url))
  let added = 0
  let alreadyKnown = 0

  for (const { url, fund_name_hint } of discovered) {
    if (registry.has(url)) {
      alreadyKnown++
      continue
    }

    const entry: UrlRegistryEntry = {
      url,
      source_name: sourceName,
      fund_name_hint,
      discovered_at: new Date().toISOString(),
      last_scraped_at: null,
      last_content_hash: null,
      status: 'pending',
      scrape_count: 0,
      error_message: null,
    }
    registry.upsert(entry)
    added++
  }

  // Mark previously active URLs that are no longer discovered as removed
  let markedRemoved = 0
  for (const entry of registry.getBySource(sourceName)) {
    if (entry.status === 'active' && !discoveredUrls.has(entry.url)) {
      registry.markRemoved(entry.url)
      markedRemoved++
      logger.warn('URL no longer on listing page — marking removed', { url: entry.url })
    }
  }

  logger.info('Registry sync complete', { sourceName, added, alreadyKnown, markedRemoved })
  return { added, alreadyKnown, markedRemoved }
}
