import fs from 'fs/promises'
import path from 'path'
import readline from 'readline'
import { createReadStream } from 'fs'
import type { UrlRegistryEntry } from '../types/registry'
import type { SourceName } from '../types/canonical'
import { logger } from '../logger'

function registryPath(): string {
  return path.join(process.env.DATA_DIR ?? './data', 'url-registry.jsonl')
}

export class UrlRegistry {
  private cache: Map<string, UrlRegistryEntry> = new Map()
  private loaded = false

  async load(): Promise<void> {
    try {
      await fs.access(registryPath())
    } catch {
      // Registry file does not exist yet — that is fine on first run
      this.loaded = true
      return
    }

    const rl = readline.createInterface({
      input: createReadStream(registryPath(), 'utf8'),
      crlfDelay: Infinity,
    })

    for await (const line of rl) {
      const trimmed = line.trim()
      if (!trimmed) continue
      try {
        const entry = JSON.parse(trimmed) as UrlRegistryEntry
        this.cache.set(entry.url, entry)
      } catch {
        logger.warn('Skipping malformed registry line', { line: trimmed })
      }
    }

    this.loaded = true
    logger.info('Registry loaded', { count: this.cache.size })
  }

  private ensureLoaded(): void {
    if (!this.loaded) throw new Error('Registry not loaded — call load() first')
  }

  has(url: string): boolean {
    this.ensureLoaded()
    return this.cache.has(url)
  }

  get(url: string): UrlRegistryEntry | undefined {
    this.ensureLoaded()
    return this.cache.get(url)
  }

  getAll(): UrlRegistryEntry[] {
    this.ensureLoaded()
    return Array.from(this.cache.values())
  }

  getBySource(sourceName: SourceName): UrlRegistryEntry[] {
    this.ensureLoaded()
    return this.getAll().filter(e => e.source_name === sourceName)
  }

  getActive(): UrlRegistryEntry[] {
    this.ensureLoaded()
    return this.getAll().filter(e => e.status === 'active' || e.status === 'pending')
  }

  upsert(entry: UrlRegistryEntry): void {
    this.ensureLoaded()
    this.cache.set(entry.url, entry)
  }

  markScraped(url: string, contentHash: string): void {
    this.ensureLoaded()
    const entry = this.cache.get(url)
    if (!entry) throw new Error(`URL not in registry: ${url}`)
    this.cache.set(url, {
      ...entry,
      last_scraped_at: new Date().toISOString(),
      last_content_hash: contentHash,
      status: 'active',
      scrape_count: entry.scrape_count + 1,
      error_message: null,
    })
  }

  markFailed(url: string, errorMessage: string): void {
    this.ensureLoaded()
    const entry = this.cache.get(url)
    if (!entry) return
    this.cache.set(url, {
      ...entry,
      status: 'failed',
      error_message: errorMessage,
    })
  }

  markRemoved(url: string): void {
    this.ensureLoaded()
    const entry = this.cache.get(url)
    if (!entry) return
    this.cache.set(url, { ...entry, status: 'removed' })
  }

  async save(): Promise<void> {
    this.ensureLoaded()
    await fs.mkdir(path.dirname(registryPath()), { recursive: true })
    const lines = Array.from(this.cache.values())
      .map(entry => JSON.stringify(entry))
      .join('\n')
    await fs.writeFile(registryPath(), lines + '\n', 'utf8')
    logger.info('Registry saved', { count: this.cache.size })
  }

  stats(): { total: number; active: number; pending: number; failed: number; removed: number } {
    const all = this.getAll()
    return {
      total: all.length,
      active: all.filter(e => e.status === 'active').length,
      pending: all.filter(e => e.status === 'pending').length,
      failed: all.filter(e => e.status === 'failed').length,
      removed: all.filter(e => e.status === 'removed').length,
    }
  }
}
