import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import fs from 'fs/promises'
import path from 'path'
import os from 'os'
import { saveRawFundData, loadRawFundData, listRawFiles } from '@/lib/storage/raw-storage'
import { saveProcessedFund, loadCanonicalFund, listCanonicalFiles } from '@/lib/storage/processed-storage'
import { listProcessedFunds } from '@/lib/processors/markdown-generator'
import type { RawFundData } from '@/lib/types/scraper'
import type { CanonicalFundRecord } from '@/lib/types/canonical'

let tmpDir: string

beforeEach(async () => {
  tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'mf-test-'))
  process.env.DATA_DIR = tmpDir
})

afterEach(async () => {
  await fs.rm(tmpDir, { recursive: true, force: true })
  delete process.env.DATA_DIR
})

function makeRaw(): RawFundData {
  return {
    url: 'https://www.valueresearchonline.com/funds/15831/test-large-cap-fund/',
    source_name: 'value_research',
    scraped_at: '2024-01-15T10:00:00.000Z',
    content_hash: 'abc123',
    http_status: 200,
    extracted: {
      fund_name: 'Test Large Cap Fund',
      amc_name: 'Test AMC',
      category: null, fund_type: null, risk_level: null,
      expense_ratio_text: null, exit_load_text: null, aum_text: null, nav_text: null,
      fund_manager: null, launch_date_text: null, minimum_sip_text: null,
      minimum_investment_text: null, fund_objective: null, investment_strategy: null,
      top_holdings_raw: [], sector_allocation_raw: [],
      asset_allocation_raw: { equity_text: null, debt_text: null, cash_text: null, other_text: null },
      return_1y_text: null, return_3y_text: null, return_5y_text: null,
      benchmark: null, tax_information: null, fund_description: null, faq_raw: [],
    },
  }
}

function makeCanonical(): CanonicalFundRecord {
  return {
    fund_name: 'Test Large Cap Fund',
    amc_name: 'Test AMC',
    category: 'Equity > Large Cap',
    fund_type: 'Open-ended',
    risk_level: null,
    expense_ratio: null,
    exit_load: null,
    aum: null,
    nav: null,
    fund_manager: null,
    launch_date: null,
    minimum_sip: null,
    minimum_investment: null,
    fund_objective: null,
    investment_strategy: null,
    top_holdings: [],
    sector_allocation: [],
    asset_allocation: { equity: null, debt: null, cash: null, other: null },
    return_1y: null,
    return_3y: null,
    return_5y: null,
    benchmark: null,
    tax_information: null,
    fund_description: null,
    faq_content: [],
    source_name: 'value_research',
    source_url: 'https://www.valueresearchonline.com/funds/15831/test-large-cap-fund/',
    last_scraped_date: new Date().toISOString(),
    schema_version: '1.0',
  }
}

describe('raw storage', () => {
  it('saves and loads raw fund data', async () => {
    const raw = makeRaw()
    const filepath = await saveRawFundData(raw)

    expect(filepath).toContain('.json')

    const loaded = await loadRawFundData(filepath)
    expect(loaded.url).toBe(raw.url)
    expect(loaded.source_name).toBe(raw.source_name)
    expect(loaded.content_hash).toBe(raw.content_hash)
    expect(loaded.extracted.fund_name).toBe('Test Large Cap Fund')
  })

  it('creates directory if it does not exist', async () => {
    const raw = makeRaw()
    await saveRawFundData(raw)

    const dir = path.join(tmpDir, 'raw', 'value-research')
    const stat = await fs.stat(dir)
    expect(stat.isDirectory()).toBe(true)
  })

  it('lists raw files for a source', async () => {
    await saveRawFundData(makeRaw())
    const files = await listRawFiles('value_research')
    expect(files.length).toBe(1)
    expect(files[0]).toContain('.json')
  })

  it('returns empty array when no files exist', async () => {
    const files = await listRawFiles('morningstar')
    expect(files).toEqual([])
  })
})

describe('processed storage', () => {
  it('saves canonical and generates section markdown', async () => {
    const canonical = makeCanonical()
    await saveProcessedFund(canonical)

    const canonicalDir = path.join(tmpDir, 'processed', 'canonical')
    const files = await fs.readdir(canonicalDir)
    expect(files.some(f => f.endsWith('.json'))).toBe(true)
  })

  it('creates markdown files for each section', async () => {
    const canonical = makeCanonical()
    await saveProcessedFund(canonical)

    const mdDir = path.join(tmpDir, 'processed', 'markdown')
    const slugDirs = await fs.readdir(mdDir)
    expect(slugDirs.length).toBeGreaterThan(0)

    const mdFiles = await fs.readdir(path.join(mdDir, slugDirs[0]))
    expect(mdFiles.some(f => f === 'fund_overview.md')).toBe(true)
    expect(mdFiles.some(f => f === 'returns.md')).toBe(true)
  })

  it('creates metadata JSON for each section', async () => {
    await saveProcessedFund(makeCanonical())

    const metaDir = path.join(tmpDir, 'processed', 'metadata')
    const slugDirs = await fs.readdir(metaDir)
    const metaFiles = await fs.readdir(path.join(metaDir, slugDirs[0]))
    expect(metaFiles.some(f => f === 'fund_overview.json')).toBe(true)
  })

  it('lists canonical files', async () => {
    await saveProcessedFund(makeCanonical())
    const files = await listCanonicalFiles()
    expect(files.length).toBe(1)
  })

  it('filters canonical files by source', async () => {
    await saveProcessedFund(makeCanonical())
    const vrFiles = await listCanonicalFiles('value_research')
    const msFiles = await listCanonicalFiles('morningstar')
    expect(vrFiles.length).toBe(1)
    expect(msFiles.length).toBe(0)
  })

  it('listCanonicalFiles returns empty array when canonical dir does not exist', async () => {
    // No saveProcessedFund call → canonical dir never created
    const files = await listCanonicalFiles()
    expect(files).toEqual([])
  })

  it('loadCanonicalFund reads and parses a saved canonical file', async () => {
    const canonical = makeCanonical()
    await saveProcessedFund(canonical)
    const files = await listCanonicalFiles('value_research')
    expect(files.length).toBe(1)

    const loaded = await loadCanonicalFund(files[0])
    expect(loaded.fund_name).toBe(canonical.fund_name)
    expect(loaded.amc_name).toBe(canonical.amc_name)
    expect(loaded.source_name).toBe(canonical.source_name)
    expect(loaded.schema_version).toBe('1.0')
  })
})

describe('listProcessedFunds', () => {
  it('returns empty array when markdown directory does not exist', async () => {
    // Fresh tmpDir — no saveProcessedFund yet → markdown dir not created
    const funds = await listProcessedFunds()
    expect(funds).toEqual([])
  })

  it('returns fund slugs after processing', async () => {
    await saveProcessedFund(makeCanonical())
    const funds = await listProcessedFunds()
    expect(funds.length).toBeGreaterThan(0)
    expect(funds[0]).toContain('test-large-cap-fund')
  })
})
