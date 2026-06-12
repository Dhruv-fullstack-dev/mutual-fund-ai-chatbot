import fs from 'fs/promises'
import path from 'path'
import type { RawFundData } from '../types/scraper'
import { logger } from '../logger'

function rawDir(sourceName: string): string {
  return path.join(process.env.DATA_DIR ?? './data', 'raw', sourceName.replace(/_/g, '-'))
}

function safeName(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80)
}

function rawFilename(url: string, scrapedAt: string): string {
  // Extract slug from URL path
  const urlPath = new URL(url).pathname.replace(/\/$/, '')
  const slug = safeName(urlPath.split('/').filter(Boolean).join('-'))
  const ts = scrapedAt.replace(/[:.]/g, '-').replace('T', '_').slice(0, 19)
  return `${slug}__${ts}.json`
}

export async function saveRawFundData(raw: RawFundData): Promise<string> {
  const dir = rawDir(raw.source_name)
  await fs.mkdir(dir, { recursive: true })

  const filename = rawFilename(raw.url, raw.scraped_at)
  const filepath = path.join(dir, filename)

  await fs.writeFile(filepath, JSON.stringify(raw, null, 2), 'utf8')

  logger.info('Raw fund data saved', {
    source: raw.source_name,
    fund: raw.extracted.fund_name,
    path: filepath,
  })

  return filepath
}

export async function loadRawFundData(filepath: string): Promise<RawFundData> {
  const content = await fs.readFile(filepath, 'utf8')
  return JSON.parse(content) as RawFundData
}

export async function listRawFiles(sourceName: string): Promise<string[]> {
  const dir = rawDir(sourceName)
  try {
    const files = await fs.readdir(dir)
    return files.filter(f => f.endsWith('.json')).map(f => path.join(dir, f))
  } catch {
    return []
  }
}
