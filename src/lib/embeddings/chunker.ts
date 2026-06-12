import type { SectionDocument } from '../types/canonical'
import type { FundChunk } from '../types/embedding'

function tokenEstimate(text: string): number {
  // Rough approximation: 4 chars per token
  return Math.ceil(text.length / 4)
}

export function chunkSectionDocument(section: SectionDocument): FundChunk {
  return {
    chunk_id: section.doc_id,
    fund_name: section.fund_name,
    amc_name: section.amc_name,
    category: (section.structured_data.category as string | null | undefined) ?? null,
    source_name: section.source_name,
    source_url: section.source_url,
    source_priority: section.source_priority,
    section_type: section.section_type,
    section_heading: section.section_heading,
    scrape_date: section.scrape_date,
    content: section.content_markdown,
    structured_data: section.structured_data,
    char_count: section.content_markdown.length,
    token_estimate: tokenEstimate(section.content_markdown),
  }
}

export function chunkSectionDocuments(sections: SectionDocument[]): FundChunk[] {
  return sections.map(chunkSectionDocument)
}

export function validateChunk(chunk: FundChunk): string[] {
  const errors: string[] = []
  if (!chunk.chunk_id) errors.push('chunk_id is empty')
  if (!chunk.fund_name) errors.push('fund_name is empty')
  if (!chunk.content) errors.push('content is empty')
  if (chunk.char_count === 0) errors.push('content has zero length')
  if (chunk.token_estimate > 2048)
    errors.push(`token_estimate ${chunk.token_estimate} exceeds model limit 2048`)
  return errors
}
