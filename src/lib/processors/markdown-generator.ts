import fs from 'fs/promises'
import path from 'path'
import type { SectionDocument } from '../types/canonical'
import { logger } from '../logger'

function markdownDir(): string {
  return path.join(process.env.DATA_DIR ?? './data', 'processed', 'markdown')
}

function metadataDir(): string {
  return path.join(process.env.DATA_DIR ?? './data', 'processed', 'metadata')
}

function safeName(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80)
}

function fundSlug(fundName: string, sourceName: string): string {
  return `${safeName(fundName)}__${sourceName}`
}

export async function saveMarkdownAndMetadata(sections: SectionDocument[]): Promise<void> {
  if (sections.length === 0) return

  const { fund_name, source_name } = sections[0]
  const slug = fundSlug(fund_name, source_name)

  const mdDir = path.join(markdownDir(), slug)
  const metaDir = path.join(metadataDir(), slug)

  await fs.mkdir(mdDir, { recursive: true })
  await fs.mkdir(metaDir, { recursive: true })

  for (const section of sections) {
    const filename = `${section.section_type}`

    const mdPath = path.join(mdDir, `${filename}.md`)
    const metaPath = path.join(metaDir, `${filename}.json`)

    await fs.writeFile(mdPath, section.content_markdown, 'utf8')

    const metadata = {
      doc_id: section.doc_id,
      fund_name: section.fund_name,
      amc_name: section.amc_name,
      source_name: section.source_name,
      source_url: section.source_url,
      source_priority: section.source_priority,
      section_type: section.section_type,
      section_heading: section.section_heading,
      scrape_date: section.scrape_date,
      version: section.version,
      status: section.status,
      structured_data: section.structured_data,
    }

    await fs.writeFile(metaPath, JSON.stringify(metadata, null, 2), 'utf8')
  }

  logger.info('Markdown and metadata saved', {
    fund: fund_name,
    source: source_name,
    sections: sections.length,
    slug,
  })
}

export async function listProcessedFunds(): Promise<string[]> {
  try {
    const entries = await fs.readdir(markdownDir(), { withFileTypes: true })
    return entries.filter(e => e.isDirectory()).map(e => e.name)
  } catch {
    return []
  }
}
