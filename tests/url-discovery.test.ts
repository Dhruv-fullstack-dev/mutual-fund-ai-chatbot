import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import fs from 'fs/promises'
import path from 'path'
import os from 'os'
import { UrlRegistry } from '@/lib/discovery/url-registry'
import { syncRegistryWithDiscovery } from '@/lib/discovery/url-discoverer'
import type { DiscoveredUrl } from '@/lib/types/scraper'
import type { UrlRegistryEntry } from '@/lib/types/registry'

let tmpDir: string

beforeEach(async () => {
  tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'mf-registry-'))
  process.env.DATA_DIR = tmpDir
})

afterEach(async () => {
  await fs.rm(tmpDir, { recursive: true, force: true })
  delete process.env.DATA_DIR
})

function makeEntry(url: string, status: UrlRegistryEntry['status'] = 'pending'): UrlRegistryEntry {
  return {
    url,
    source_name: 'value_research',
    fund_name_hint: 'Test Fund',
    discovered_at: new Date().toISOString(),
    last_scraped_at: null,
    last_content_hash: null,
    status,
    scrape_count: 0,
    error_message: null,
  }
}

describe('UrlRegistry', () => {
  it('loads empty when file does not exist', async () => {
    const registry = new UrlRegistry()
    await registry.load()
    expect(registry.getAll()).toEqual([])
    expect(registry.stats().total).toBe(0)
  })

  it('upserts and retrieves entries', async () => {
    const registry = new UrlRegistry()
    await registry.load()

    const entry = makeEntry('https://www.valueresearchonline.com/funds/123/test-fund/')
    registry.upsert(entry)

    expect(registry.has(entry.url)).toBe(true)
    expect(registry.get(entry.url)?.fund_name_hint).toBe('Test Fund')
  })

  it('saves and reloads from JSONL', async () => {
    const registry = new UrlRegistry()
    await registry.load()
    registry.upsert(makeEntry('https://www.valueresearchonline.com/funds/1/fund-a/'))
    registry.upsert(makeEntry('https://www.valueresearchonline.com/funds/2/fund-b/'))
    await registry.save()

    const registry2 = new UrlRegistry()
    await registry2.load()
    expect(registry2.getAll().length).toBe(2)
    expect(registry2.has('https://www.valueresearchonline.com/funds/1/fund-a/')).toBe(true)
  })

  it('markScraped updates status to active', async () => {
    const registry = new UrlRegistry()
    await registry.load()
    const url = 'https://www.valueresearchonline.com/funds/1/fund-a/'
    registry.upsert(makeEntry(url))
    registry.markScraped(url, 'hash-abc')

    const entry = registry.get(url)!
    expect(entry.status).toBe('active')
    expect(entry.scrape_count).toBe(1)
    expect(entry.last_content_hash).toBe('hash-abc')
  })

  it('markFailed updates status to failed', async () => {
    const registry = new UrlRegistry()
    await registry.load()
    const url = 'https://www.valueresearchonline.com/funds/1/fund-a/'
    registry.upsert(makeEntry(url))
    registry.markFailed(url, 'timeout error')

    const entry = registry.get(url)!
    expect(entry.status).toBe('failed')
    expect(entry.error_message).toBe('timeout error')
  })

  it('markRemoved sets status to removed', async () => {
    const registry = new UrlRegistry()
    await registry.load()
    const url = 'https://www.valueresearchonline.com/funds/1/fund-a/'
    registry.upsert(makeEntry(url, 'active'))
    registry.markRemoved(url)
    expect(registry.get(url)?.status).toBe('removed')
  })

  it('getBySource filters correctly', async () => {
    const registry = new UrlRegistry()
    await registry.load()

    registry.upsert(makeEntry('https://www.valueresearchonline.com/funds/1/fund-a/'))
    const msEntry: UrlRegistryEntry = {
      ...makeEntry('https://www.morningstar.in/mutualfunds/f00001/test/overview.aspx'),
      source_name: 'morningstar',
    }
    registry.upsert(msEntry)

    expect(registry.getBySource('value_research').length).toBe(1)
    expect(registry.getBySource('morningstar').length).toBe(1)
  })

  it('getActive returns pending and active only', async () => {
    const registry = new UrlRegistry()
    await registry.load()

    registry.upsert(makeEntry('https://www.valueresearchonline.com/funds/1/fund-a/', 'pending'))
    registry.upsert(makeEntry('https://www.valueresearchonline.com/funds/2/fund-b/', 'active'))
    registry.upsert(makeEntry('https://www.valueresearchonline.com/funds/3/fund-c/', 'failed'))
    registry.upsert(makeEntry('https://www.valueresearchonline.com/funds/4/fund-d/', 'removed'))

    const active = registry.getActive()
    expect(active.length).toBe(2)
  })

  it('stats returns correct counts', async () => {
    const registry = new UrlRegistry()
    await registry.load()

    registry.upsert(makeEntry('https://www.valueresearchonline.com/funds/1/a/', 'active'))
    registry.upsert(makeEntry('https://www.valueresearchonline.com/funds/2/b/', 'pending'))
    registry.upsert(makeEntry('https://www.valueresearchonline.com/funds/3/c/', 'failed'))

    const stats = registry.stats()
    expect(stats.total).toBe(3)
    expect(stats.active).toBe(1)
    expect(stats.pending).toBe(1)
    expect(stats.failed).toBe(1)
    expect(stats.removed).toBe(0)
  })

  it('throws if used before load()', () => {
    const registry = new UrlRegistry()
    expect(() => registry.has('any-url')).toThrow('Registry not loaded')
  })
})

describe('syncRegistryWithDiscovery', () => {
  it('adds new URLs to registry', async () => {
    const registry = new UrlRegistry()
    await registry.load()

    const discovered: DiscoveredUrl[] = [
      { url: 'https://www.valueresearchonline.com/funds/1/fund-a/', fund_name_hint: 'Fund A' },
      { url: 'https://www.valueresearchonline.com/funds/2/fund-b/', fund_name_hint: 'Fund B' },
    ]

    const result = await syncRegistryWithDiscovery(registry, discovered, 'value_research')
    expect(result.added).toBe(2)
    expect(result.alreadyKnown).toBe(0)
    expect(registry.getAll().length).toBe(2)
  })

  it('does not add already-known URLs', async () => {
    const registry = new UrlRegistry()
    await registry.load()

    const url = 'https://www.valueresearchonline.com/funds/1/fund-a/'
    registry.upsert(makeEntry(url, 'active'))

    const result = await syncRegistryWithDiscovery(
      registry,
      [{ url, fund_name_hint: null }],
      'value_research',
    )
    expect(result.added).toBe(0)
    expect(result.alreadyKnown).toBe(1)
  })

  it('marks active URLs not in discovered set as removed', async () => {
    const registry = new UrlRegistry()
    await registry.load()

    const url = 'https://www.valueresearchonline.com/funds/1/old-fund/'
    registry.upsert(makeEntry(url, 'active'))

    const result = await syncRegistryWithDiscovery(registry, [], 'value_research')
    expect(result.markedRemoved).toBe(1)
    expect(registry.get(url)?.status).toBe('removed')
  })

  it('does not mark pending URLs as removed', async () => {
    const registry = new UrlRegistry()
    await registry.load()

    const url = 'https://www.valueresearchonline.com/funds/1/pending-fund/'
    registry.upsert(makeEntry(url, 'pending'))

    await syncRegistryWithDiscovery(registry, [], 'value_research')
    expect(registry.get(url)?.status).toBe('pending')
  })
})
