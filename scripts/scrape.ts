#!/usr/bin/env tsx
/**
 * Scrape fund pages from the URL registry, normalise, and save.
 *
 * Usage:
 *   npm run scrape -- --source value_research --limit 10
 *   npm run scrape -- --source morningstar
 *   npm run scrape           (scrapes all pending URLs from all sources)
 */
import { createBrowserSession } from '../src/lib/scrapers/base-scraper'
import { scrapeValueResearchFund } from '../src/lib/scrapers/value-research/scraper'
import { scrapeMorningstarFund } from '../src/lib/scrapers/morningstar/scraper'
import { mapValueResearchToCanonical } from '../src/lib/mappers/value-research-mapper'
import { mapMorningstarToCanonical } from '../src/lib/mappers/morningstar-mapper'
import { validateCanonical } from '../src/lib/validators/canonical-validator'
import { saveRawFundData } from '../src/lib/storage/raw-storage'
import { saveProcessedFund } from '../src/lib/storage/processed-storage'
import { UrlRegistry } from '../src/lib/discovery/url-registry'
import { logger } from '../src/lib/logger'
import type { RawFundData } from '../src/lib/types/scraper'
import type { SourceName } from '../src/lib/types/canonical'

async function scrapeOne(
  session: Awaited<ReturnType<typeof createBrowserSession>>,
  url: string,
  sourceName: SourceName,
): Promise<RawFundData> {
  if (sourceName === 'value_research') {
    return scrapeValueResearchFund(session.context, url)
  } else {
    return scrapeMorningstarFund(session.context, url)
  }
}

async function main(): Promise<void> {
  const args = process.argv.slice(2)
  const sourceArg = args.includes('--source') ? (args[args.indexOf('--source') + 1] as SourceName) : null
  const limitArg = args.includes('--limit') ? parseInt(args[args.indexOf('--limit') + 1], 10) : Infinity

  const registry = new UrlRegistry()
  await registry.load()

  let pending = registry.getActive()
  if (sourceArg) pending = pending.filter(e => e.source_name === sourceArg)
  if (isFinite(limitArg)) pending = pending.slice(0, limitArg)

  logger.info('Starting scrape run', { total: pending.length, source: sourceArg ?? 'all' })

  if (pending.length === 0) {
    logger.warn('No pending URLs found — run discover first')
    return
  }

  const session = await createBrowserSession()
  let success = 0
  let failed = 0

  try {
    for (const entry of pending) {
      try {
        const raw = await scrapeOne(session, entry.url, entry.source_name)

        // Save raw
        await saveRawFundData(raw)

        // Map to canonical
        const canonical =
          entry.source_name === 'value_research'
            ? mapValueResearchToCanonical(raw)
            : mapMorningstarToCanonical(raw)

        // Validate
        const validation = validateCanonical(canonical)
        if (!validation.valid) {
          logger.warn('Canonical validation failed', { url: entry.url, errors: validation.errors })
          registry.markFailed(entry.url, `Validation: ${validation.errors.join('; ')}`)
          failed++
          continue
        }

        if (validation.warnings.length > 0) {
          logger.warn('Canonical validation warnings', { url: entry.url, warnings: validation.warnings })
        }

        // Save processed
        await saveProcessedFund(canonical)

        registry.markScraped(entry.url, raw.content_hash)
        success++

        logger.info('Fund scraped and processed', {
          fund: canonical.fund_name,
          source: canonical.source_name,
        })
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err)
        logger.error('Failed to scrape URL', { url: entry.url, error: msg })
        registry.markFailed(entry.url, msg)
        failed++
      }
    }
  } finally {
    await session.close()
  }

  await registry.save()

  logger.info('Scrape run complete', { success, failed, total: pending.length })
  console.log(`\nDone: ${success} succeeded, ${failed} failed out of ${pending.length} total.`)
}

main().catch(err => {
  logger.error('Scrape script failed', { error: String(err) })
  process.exit(1)
})
