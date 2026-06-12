#!/usr/bin/env tsx
/**
 * Full pipeline: discover → scrape → process.
 *
 * Usage:
 *   npm run pipeline -- --source value_research
 *   npm run pipeline -- --source morningstar --limit 5
 *   npm run pipeline
 */
import { chromium } from 'playwright'
import { SOURCES, getSourceConfig } from '../src/lib/config/sources'
import { UrlRegistry } from '../src/lib/discovery/url-registry'
import { discoverFundUrls, syncRegistryWithDiscovery } from '../src/lib/discovery/url-discoverer'
import { createBrowserSession } from '../src/lib/scrapers/base-scraper'
import { scrapeValueResearchFund } from '../src/lib/scrapers/value-research/scraper'
import { scrapeMorningstarFund } from '../src/lib/scrapers/morningstar/scraper'
import { mapValueResearchToCanonical } from '../src/lib/mappers/value-research-mapper'
import { mapMorningstarToCanonical } from '../src/lib/mappers/morningstar-mapper'
import { validateCanonical } from '../src/lib/validators/canonical-validator'
import { saveRawFundData } from '../src/lib/storage/raw-storage'
import { saveProcessedFund } from '../src/lib/storage/processed-storage'
import { logger } from '../src/lib/logger'
import type { SourceName } from '../src/lib/types/canonical'

async function main(): Promise<void> {
  const args = process.argv.slice(2)
  const sourceArg = args.includes('--source') ? (args[args.indexOf('--source') + 1] as SourceName) : null
  const limitArg = args.includes('--limit') ? parseInt(args[args.indexOf('--limit') + 1], 10) : Infinity

  const sourcesToRun = sourceArg ? [getSourceConfig(sourceArg)] : SOURCES

  logger.info('Pipeline started', {
    sources: sourcesToRun.map(s => s.source_name),
    limit: isFinite(limitArg) ? limitArg : 'all',
  })

  // ── Phase 1: Discovery ────────────────────────────────────────────────────
  const registry = new UrlRegistry()
  await registry.load()

  const discoveryBrowser = await chromium.launch({ headless: true })
  try {
    for (const config of sourcesToRun) {
      const discovered = await discoverFundUrls(discoveryBrowser, config)
      await syncRegistryWithDiscovery(registry, discovered, config.source_name)
    }
  } finally {
    await discoveryBrowser.close()
  }
  await registry.save()
  logger.info('Discovery phase complete', registry.stats())

  // ── Phase 2: Scrape & Process ─────────────────────────────────────────────
  let pending = registry.getActive()
  if (sourceArg) pending = pending.filter(e => e.source_name === sourceArg)
  if (isFinite(limitArg)) pending = pending.slice(0, limitArg)

  logger.info('Scraping phase starting', { count: pending.length })

  const session = await createBrowserSession()
  let success = 0
  let failed = 0

  try {
    for (const entry of pending) {
      try {
        const raw =
          entry.source_name === 'value_research'
            ? await scrapeValueResearchFund(session.context, entry.url)
            : await scrapeMorningstarFund(session.context, entry.url)

        await saveRawFundData(raw)

        const canonical =
          entry.source_name === 'value_research'
            ? mapValueResearchToCanonical(raw)
            : mapMorningstarToCanonical(raw)

        const { valid, errors, warnings } = validateCanonical(canonical)
        if (!valid) {
          logger.warn('Validation failed — skipping', { url: entry.url, errors })
          registry.markFailed(entry.url, errors.join('; '))
          failed++
          continue
        }

        if (warnings.length > 0) {
          logger.warn('Validation warnings', { url: entry.url, warnings })
        }

        await saveProcessedFund(canonical)
        registry.markScraped(entry.url, raw.content_hash)
        success++
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err)
        logger.error('Pipeline error for URL', { url: entry.url, error: msg })
        registry.markFailed(entry.url, msg)
        failed++
      }
    }
  } finally {
    await session.close()
  }

  await registry.save()

  const finalStats = registry.stats()
  logger.info('Pipeline complete', { scrapeSuccess: success, scrapeFailed: failed, ...finalStats })

  console.log('\n══════════════════════════════════════')
  console.log('Pipeline complete')
  console.log(`  Scraped:  ${success}`)
  console.log(`  Failed:   ${failed}`)
  console.log(`  Registry: ${JSON.stringify(finalStats)}`)
  console.log('══════════════════════════════════════')
}

main().catch(err => {
  logger.error('Pipeline failed', { error: String(err) })
  process.exit(1)
})
