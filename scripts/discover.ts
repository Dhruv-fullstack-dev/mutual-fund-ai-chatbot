#!/usr/bin/env tsx
/**
 * Discover fund URLs from listing pages and save to URL registry.
 *
 * Usage:
 *   npm run discover -- --source value_research
 *   npm run discover -- --source morningstar
 *   npm run discover           (discovers all sources)
 */
import { chromium } from 'playwright'
import { SOURCES, getSourceConfig } from '../src/lib/config/sources'
import { UrlRegistry } from '../src/lib/discovery/url-registry'
import { discoverFundUrls, syncRegistryWithDiscovery } from '../src/lib/discovery/url-discoverer'
import { logger } from '../src/lib/logger'
import type { SourceName } from '../src/lib/types/canonical'

async function main(): Promise<void> {
  const args = process.argv.slice(2)
  const sourceArg = args.includes('--source') ? args[args.indexOf('--source') + 1] : null

  const sourcesToRun = sourceArg
    ? [getSourceConfig(sourceArg as SourceName)]
    : SOURCES

  logger.info('Starting URL discovery', {
    sources: sourcesToRun.map(s => s.source_name),
  })

  const registry = new UrlRegistry()
  await registry.load()

  const browser = await chromium.launch({ headless: true })

  try {
    for (const config of sourcesToRun) {
      logger.info(`Discovering ${config.source_name}`)
      const discovered = await discoverFundUrls(browser, config)

      const stats = await syncRegistryWithDiscovery(registry, discovered, config.source_name)
      logger.info(`${config.source_name} discovery done`, stats)
    }
  } finally {
    await browser.close()
  }

  await registry.save()

  const stats = registry.stats()
  logger.info('Discovery complete', stats)
  console.log('\nRegistry stats:', JSON.stringify(stats, null, 2))
}

main().catch(err => {
  logger.error('Discovery failed', { error: String(err) })
  process.exit(1)
})
