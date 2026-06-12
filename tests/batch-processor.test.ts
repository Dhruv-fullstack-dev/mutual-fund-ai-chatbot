import { describe, it, expect, vi, beforeEach } from 'vitest'
import type { FundChunk } from '@/lib/types/embedding'
import { BatchProcessor } from '@/lib/embeddings/batch-processor'

vi.mock('fs/promises')
import * as fs from 'fs/promises'

const FAKE_VECTOR = Array.from({ length: 768 }, () => 0.1)

function makeChunk(id: string, overrides: Partial<FundChunk> = {}): FundChunk {
  return {
    chunk_id: id.padEnd(64, '0'),
    fund_name: 'Test Fund',
    amc_name: 'Test AMC',
    category: 'Equity',
    source_name: 'value_research',
    source_url: 'https://example.com/fund',
    source_priority: 1,
    section_type: 'fund_overview',
    section_heading: 'Fund Overview',
    scrape_date: '2024-01-15T10:00:00.000Z',
    content: 'Some fund content for embedding.',
    structured_data: {},
    char_count: 31,
    token_estimate: 8,
    ...overrides,
  }
}

function makeEmbedder() {
  return {
    embed: vi.fn().mockResolvedValue(FAKE_VECTOR),
    embedBatch: vi.fn().mockResolvedValue([FAKE_VECTOR]),
    getStats: vi.fn().mockReturnValue({ total_chars: 100, total_requests: 1, estimated_cost_usd: 0.000004 }),
    resetStats: vi.fn(),
  }
}

function makeQdrant(existingIds: string[] = []) {
  return {
    ensureCollection: vi.fn().mockResolvedValue(undefined),
    collectionExists: vi.fn().mockResolvedValue(true),
    getExistingIds: vi.fn().mockImplementation(async (ids: string[]) => {
      return new Set(ids.filter(id => existingIds.includes(id)))
    }),
    upsertPoints: vi.fn().mockResolvedValue(undefined),
    deletePoints: vi.fn().mockResolvedValue(undefined),
    search: vi.fn().mockResolvedValue([]),
    collectionName: 'mutual_funds',
  }
}

beforeEach(() => {
  vi.clearAllMocks()
})

describe('BatchProcessor.processChunks — basic flow', () => {
  it('embeds and upserts all chunks', async () => {
    const embedder = makeEmbedder()
    const qdrant = makeQdrant()
    const processor = new BatchProcessor(
      embedder as never,
      qdrant as never,
      { batch_size: 50, skip_existing: false },
    )

    const chunks = [makeChunk('aaa'), makeChunk('bbb')]
    const stats = await processor.processChunks(chunks)

    expect(stats.total).toBe(2)
    expect(stats.embedded).toBe(2)
    expect(stats.failed).toBe(0)
    expect(qdrant.upsertPoints).toHaveBeenCalledTimes(1)
  })

  it('returns zero counts for empty input', async () => {
    const processor = new BatchProcessor(makeEmbedder() as never, makeQdrant() as never)
    const stats = await processor.processChunks([])
    expect(stats.total).toBe(0)
    expect(stats.embedded).toBe(0)
  })
})

describe('BatchProcessor — duplicate prevention', () => {
  it('skips chunks already in Qdrant when skip_existing=true', async () => {
    const existingId = 'aaa'.padEnd(64, '0')
    const embedder = makeEmbedder()
    const qdrant = makeQdrant([existingId])
    const processor = new BatchProcessor(
      embedder as never,
      qdrant as never,
      { skip_existing: true },
    )

    const chunks = [makeChunk('aaa'), makeChunk('bbb')]
    const stats = await processor.processChunks(chunks)

    expect(stats.skipped).toBe(1)
    expect(stats.embedded).toBe(1)
    expect(embedder.embed).toHaveBeenCalledTimes(1)
  })

  it('does not skip when skip_existing=false', async () => {
    const existingId = 'aaa'.padEnd(64, '0')
    const embedder = makeEmbedder()
    const qdrant = makeQdrant([existingId])
    const processor = new BatchProcessor(
      embedder as never,
      qdrant as never,
      { skip_existing: false },
    )

    const chunks = [makeChunk('aaa'), makeChunk('bbb')]
    const stats = await processor.processChunks(chunks)

    expect(stats.skipped).toBe(0)
    expect(stats.embedded).toBe(2)
  })

  it('skips all when all already exist', async () => {
    const ids = ['aaa'.padEnd(64, '0'), 'bbb'.padEnd(64, '0')]
    const embedder = makeEmbedder()
    const qdrant = makeQdrant(ids)
    const processor = new BatchProcessor(
      embedder as never,
      qdrant as never,
      { skip_existing: true },
    )

    const chunks = [makeChunk('aaa'), makeChunk('bbb')]
    const stats = await processor.processChunks(chunks)

    expect(stats.skipped).toBe(2)
    expect(stats.embedded).toBe(0)
    expect(embedder.embed).not.toHaveBeenCalled()
  })
})

describe('BatchProcessor — dry run', () => {
  it('skips embedding and upsert in dry run mode', async () => {
    const embedder = makeEmbedder()
    const qdrant = makeQdrant()
    const processor = new BatchProcessor(
      embedder as never,
      qdrant as never,
      { dry_run: true },
    )

    const stats = await processor.processChunks([makeChunk('aaa'), makeChunk('bbb')])

    expect(embedder.embed).not.toHaveBeenCalled()
    expect(qdrant.upsertPoints).not.toHaveBeenCalled()
    expect(stats.total).toBe(2)
    expect(stats.embedded).toBe(0)
  })
})

describe('BatchProcessor — batching', () => {
  it('splits work into correct number of batches', async () => {
    const embedder = makeEmbedder()
    const qdrant = makeQdrant()
    const processor = new BatchProcessor(
      embedder as never,
      qdrant as never,
      { batch_size: 3, skip_existing: false },
    )

    const chunks = Array.from({ length: 7 }, (_, i) => makeChunk(String(i).padStart(3, '0')))
    const stats = await processor.processChunks(chunks)

    expect(stats.embedded).toBe(7)
    // 7 chunks / 3 per batch = 3 batches
    expect(qdrant.upsertPoints).toHaveBeenCalledTimes(3)
  })
})

describe('BatchProcessor — error handling', () => {
  it('counts embedding failures and continues', async () => {
    const embedder = makeEmbedder()
    let callCount = 0
    embedder.embed.mockImplementation(async () => {
      callCount++
      if (callCount === 2) throw new Error('API error')
      return FAKE_VECTOR
    })
    const qdrant = makeQdrant()
    const processor = new BatchProcessor(
      embedder as never,
      qdrant as never,
      { skip_existing: false, batch_size: 50 },
    )

    const chunks = [makeChunk('aaa'), makeChunk('bbb'), makeChunk('ccc')]
    const stats = await processor.processChunks(chunks)

    expect(stats.failed).toBe(1)
    expect(stats.embedded).toBe(2)
  })

  it('counts upsert failures', async () => {
    const embedder = makeEmbedder()
    const qdrant = makeQdrant()
    qdrant.upsertPoints.mockRejectedValue(new Error('Qdrant connection failed'))
    const processor = new BatchProcessor(
      embedder as never,
      qdrant as never,
      { skip_existing: false },
    )

    const chunks = [makeChunk('aaa')]
    const stats = await processor.processChunks(chunks)

    expect(stats.failed).toBe(1)
    expect(stats.embedded).toBe(0)
  })
})

describe('BatchProcessor — progress callback', () => {
  it('calls on_progress after each batch', async () => {
    const embedder = makeEmbedder()
    const qdrant = makeQdrant()
    const progressCalls: number[] = []
    const processor = new BatchProcessor(
      embedder as never,
      qdrant as never,
      {
        batch_size: 2,
        skip_existing: false,
        on_progress: stats => progressCalls.push(stats.embedded ?? 0),
      },
    )

    const chunks = [makeChunk('aaa'), makeChunk('bbb'), makeChunk('ccc')]
    await processor.processChunks(chunks)

    expect(progressCalls.length).toBeGreaterThan(0)
  })
})

describe('BatchProcessor — stats', () => {
  it('tracks total character count', async () => {
    const embedder = makeEmbedder()
    const qdrant = makeQdrant()
    const processor = new BatchProcessor(
      embedder as never,
      qdrant as never,
      { skip_existing: false },
    )

    const chunks = [
      makeChunk('aaa', { content: 'a'.repeat(100), char_count: 100 }),
      makeChunk('bbb', { content: 'b'.repeat(200), char_count: 200 }),
    ]
    const stats = await processor.processChunks(chunks)
    expect(stats.total_chars).toBe(300)
  })

  it('includes duration_ms', async () => {
    const processor = new BatchProcessor(makeEmbedder() as never, makeQdrant() as never)
    const stats = await processor.processChunks([])
    expect(stats.duration_ms).toBeGreaterThanOrEqual(0)
  })
})

describe('BatchProcessor.processFromDisk', () => {
  const MOCK_SECTION_META = {
    doc_id: 'abc'.padEnd(64, '0'),
    fund_name: 'SBI Bluechip Fund',
    amc_name: 'SBI Mutual Fund',
    category: 'Equity > Large Cap',
    source_name: 'value_research',
    source_url: 'https://example.com/sbi-bluechip',
    source_priority: 1,
    section_type: 'fund_overview',
    section_heading: 'Fund Overview',
    scrape_date: '2024-01-15T10:00:00.000Z',
    structured_data: {},
  }

  it('returns zero stats when metadata directory does not exist', async () => {
    vi.mocked(fs.readdir).mockRejectedValueOnce(
      Object.assign(new Error('ENOENT: no such file or directory'), { code: 'ENOENT' }),
    )
    const processor = new BatchProcessor(makeEmbedder() as never, makeQdrant() as never)
    const stats = await processor.processFromDisk('/nonexistent/data')
    expect(stats.total).toBe(0)
    expect(stats.embedded).toBe(0)
  })

  it('loads sections from disk and embeds them', async () => {
    // readdir for metadata root → one fund directory
    vi.mocked(fs.readdir).mockResolvedValueOnce(
      [{ name: 'sbi-bluechip-fund', isDirectory: () => true }] as never,
    )
    // readdir for fund slug directory → one JSON file
    vi.mocked(fs.readdir).mockResolvedValueOnce(['fund_overview.json'] as never)
    // readFile for JSON metadata
    vi.mocked(fs.readFile).mockResolvedValueOnce(JSON.stringify(MOCK_SECTION_META) as never)
    // readFile for markdown content
    vi.mocked(fs.readFile).mockResolvedValueOnce('## SBI Bluechip Fund\n\nSome content.' as never)

    const embedder = makeEmbedder()
    const qdrant = makeQdrant()
    const processor = new BatchProcessor(embedder as never, qdrant as never, { skip_existing: false })
    const stats = await processor.processFromDisk('/test/data')

    expect(stats.total).toBe(1)
    expect(stats.embedded).toBe(1)
    expect(embedder.embed).toHaveBeenCalledTimes(1)
  })

  it('skips non-json files in fund directory', async () => {
    vi.mocked(fs.readdir).mockResolvedValueOnce(
      [{ name: 'sbi-bluechip-fund', isDirectory: () => true }] as never,
    )
    vi.mocked(fs.readdir).mockResolvedValueOnce(['fund_overview.json', 'notes.txt', '.DS_Store'] as never)
    vi.mocked(fs.readFile).mockResolvedValueOnce(JSON.stringify(MOCK_SECTION_META) as never)
    vi.mocked(fs.readFile).mockResolvedValueOnce('## Content' as never)

    const embedder = makeEmbedder()
    const qdrant = makeQdrant()
    const processor = new BatchProcessor(embedder as never, qdrant as never, { skip_existing: false })
    const stats = await processor.processFromDisk('/test/data')

    // Only the .json file should be processed
    expect(stats.total).toBe(1)
  })

  it('uses DATA_DIR env var when dataDir not provided', async () => {
    vi.mocked(fs.readdir).mockRejectedValueOnce(new Error('ENOENT'))
    process.env.DATA_DIR = '/env/data'
    const processor = new BatchProcessor(makeEmbedder() as never, makeQdrant() as never)
    await processor.processFromDisk()
    // readdir should have been called with a path based on /env/data
    expect(vi.mocked(fs.readdir)).toHaveBeenCalledWith(
      expect.stringContaining('/env/data'),
      expect.anything(),
    )
    delete process.env.DATA_DIR
  })
})
