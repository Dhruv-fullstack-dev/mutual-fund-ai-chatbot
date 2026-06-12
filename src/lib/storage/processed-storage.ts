import fs from 'fs/promises'
import path from 'path'
import type { CanonicalFundRecord } from '../types/canonical'
import { buildSectionDocuments } from '../processors/section-processor'
import { saveMarkdownAndMetadata } from '../processors/markdown-generator'
import { logger } from '../logger'

function canonicalDir(): string {
  return path.join(process.env.DATA_DIR ?? './data', 'processed', 'canonical')
}

function safeName(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80)
}

export async function saveProcessedFund(record: CanonicalFundRecord): Promise<void> {
  // 1. Save canonical JSON
  await fs.mkdir(canonicalDir(), { recursive: true })
  const slug = `${safeName(record.fund_name)}__${record.source_name}`
  const canonicalPath = path.join(canonicalDir(), `${slug}.json`)
  await fs.writeFile(canonicalPath, JSON.stringify(record, null, 2), 'utf8')

  // 2. Build section documents and save markdown + metadata
  const sections = buildSectionDocuments(record)
  await saveMarkdownAndMetadata(sections)

  logger.info('Processed fund saved', {
    fund: record.fund_name,
    source: record.source_name,
    sections: sections.length,
  })
}

export async function loadCanonicalFund(filepath: string): Promise<CanonicalFundRecord> {
  const content = await fs.readFile(filepath, 'utf8')
  return JSON.parse(content) as CanonicalFundRecord
}

export async function listCanonicalFiles(sourceName?: string): Promise<string[]> {
  try {
    const files = await fs.readdir(canonicalDir())
    return files
      .filter(f => {
        if (!f.endsWith('.json')) return false
        if (sourceName) return f.includes(`__${sourceName}`)
        return true
      })
      .map(f => path.join(canonicalDir(), f))
  } catch {
    return []
  }
}
