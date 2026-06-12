/**
 * Post-deployment validation script.
 *
 * Usage:
 *   DEPLOYMENT_URL=https://your-app.vercel.app npx tsx scripts/validate-deployment.ts
 *
 * Exits with code 0 if all checks pass, 1 if any fail.
 */
export {}

const BASE_URL = (process.env.DEPLOYMENT_URL ?? 'http://localhost:3000').replace(/\/$/, '')

interface CheckResult {
  name: string
  passed: boolean
  detail?: string
}

async function check(name: string, fn: () => Promise<void>): Promise<CheckResult> {
  try {
    await fn()
    return { name, passed: true }
  } catch (err) {
    const detail = err instanceof Error ? err.message : String(err)
    return { name, passed: false, detail }
  }
}

async function fetchJson(path: string): Promise<{ status: number; body: unknown }> {
  const res = await fetch(`${BASE_URL}${path}`, {
    headers: { Accept: 'application/json' },
    signal: AbortSignal.timeout(10_000),
  })
  const body = (await res.json()) as unknown
  return { status: res.status, body }
}

async function main() {
  console.log(`\nValidating deployment: ${BASE_URL}\n`)

  // Fetch /api/health once and share the result across the four health-related
  // checks below. This avoids four separate HTTP round-trips and ensures all
  // checks evaluate the same consistent snapshot.
  let healthStatus = 0
  let healthData: Record<string, unknown> | null = null
  try {
    const { status, body } = await fetchJson('/api/health')
    healthStatus = status
    healthData = body as Record<string, unknown>
  } catch {
    // healthData stays null; the checks that depend on it will report the error
  }

  const results = await Promise.all([
    // --- Health endpoint checks (use pre-fetched data) ---

    check('Health endpoint reachable', async () => {
      if (healthData === null) throw new Error('Health endpoint did not respond')
      if (healthStatus !== 200) throw new Error(`Expected 200, got ${healthStatus}`)
    }),

    check('Health status is ok or degraded (not down)', async () => {
      if (healthData === null) throw new Error('Health endpoint unreachable')
      if (!healthData.status) throw new Error('Missing status field')
      if (healthData.status === 'down') throw new Error(`Health status is down`)
    }),

    check('Gemini service configured', async () => {
      if (healthData === null) throw new Error('Health endpoint unreachable')
      const services = healthData.services as Record<string, Record<string, unknown>>
      const gemini = services?.gemini
      if (!gemini) throw new Error('Missing services.gemini in health response')
      if (gemini.status === 'not_configured') throw new Error('GEMINI_API_KEY is not set in deployment')
    }),

    check('Qdrant service reachable', async () => {
      if (healthData === null) throw new Error('Health endpoint unreachable')
      const services = healthData.services as Record<string, Record<string, unknown>>
      const qdrant = services?.qdrant
      if (!qdrant) throw new Error('Missing services.qdrant in health response')
      if (qdrant.status === 'error') throw new Error('Qdrant connection failed — check QDRANT_URL and QDRANT_API_KEY')
    }),

    // --- Other API checks (independent fetches) ---

    check('Metadata endpoint reachable', async () => {
      const { status } = await fetchJson('/api/metadata')
      if (status !== 200) throw new Error(`Expected 200, got ${status}`)
    }),

    check('Metadata returns collection info', async () => {
      const { body } = await fetchJson('/api/metadata')
      const b = body as Record<string, unknown>
      if (!b.collection) throw new Error('Missing collection field in metadata response')
      if (typeof b.points_count !== 'number') throw new Error('Missing points_count in metadata response')
    }),

    check('Refresh-status endpoint reachable', async () => {
      const { status } = await fetchJson('/api/refresh-status')
      if (status !== 200 && status !== 503) throw new Error(`Unexpected status ${status}`)
    }),

    check('Home page loads', async () => {
      const res = await fetch(BASE_URL, { signal: AbortSignal.timeout(10_000) })
      if (!res.ok) throw new Error(`Expected 2xx, got ${res.status}`)
      const html = await res.text()
      if (!html.includes('<!DOCTYPE html') && !html.includes('<html')) {
        throw new Error('Response does not look like HTML')
      }
    }),

    check('Chat page loads', async () => {
      const res = await fetch(`${BASE_URL}/chat`, { signal: AbortSignal.timeout(10_000) })
      if (!res.ok) throw new Error(`Expected 2xx, got ${res.status}`)
    }),

    check('Security headers present on HTML pages', async () => {
      const res = await fetch(BASE_URL, { signal: AbortSignal.timeout(10_000) })
      const xfo = res.headers.get('x-frame-options')
      const xcto = res.headers.get('x-content-type-options')
      if (!xfo) throw new Error('Missing X-Frame-Options header')
      if (!xcto) throw new Error('Missing X-Content-Type-Options header')
    }),

    check('Chat API rejects empty query', async () => {
      const res = await fetch(`${BASE_URL}/api/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query: '', response_mode: 'short' }),
        signal: AbortSignal.timeout(10_000),
      })
      if (res.status !== 422) throw new Error(`Expected 422 for empty query, got ${res.status}`)
    }),
  ])

  const passed = results.filter((r) => r.passed)
  const failed = results.filter((r) => !r.passed)

  for (const r of results) {
    const icon = r.passed ? '✓' : '✗'
    const detail = r.detail ? `  → ${r.detail}` : ''
    console.log(`  ${icon} ${r.name}${detail}`)
  }

  console.log(`\n${passed.length}/${results.length} checks passed`)

  if (failed.length > 0) {
    console.error(`\n${failed.length} check(s) failed:`)
    for (const r of failed) {
      console.error(`  - ${r.name}: ${r.detail}`)
    }
    process.exit(1)
  }

  console.log('\nDeployment validation passed.\n')
}

main().catch((err) => {
  console.error('Validation script error:', err)
  process.exit(1)
})
