import { createHash } from 'crypto'

export function sha256(content: string): string {
  return createHash('sha256').update(content, 'utf8').digest('hex')
}

export function contentHash(data: unknown): string {
  return sha256(JSON.stringify(data))
}

export function shortHash(content: string): string {
  return sha256(content).slice(0, 12)
}

export function docId(fundName: string, sourceName: string, sectionType: string, content: string): string {
  return sha256(`${fundName}|${sourceName}|${sectionType}|${content}`)
}
