import { describe, it, expect } from 'vitest'
import fs from 'fs'
import path from 'path'

const ROOT = path.resolve(__dirname, '..')

// ---------------------------------------------------------------------------
// .env.example
// ---------------------------------------------------------------------------

describe('.env.example', () => {
  const envExamplePath = path.join(ROOT, '.env.example')
  const content = fs.readFileSync(envExamplePath, 'utf-8')

  it('exists', () => {
    expect(fs.existsSync(envExamplePath)).toBe(true)
  })

  it('contains GEMINI_API_KEY', () => {
    expect(content).toContain('GEMINI_API_KEY')
  })

  it('contains QDRANT_URL', () => {
    expect(content).toContain('QDRANT_URL')
  })

  it('contains QDRANT_API_KEY', () => {
    expect(content).toContain('QDRANT_API_KEY')
  })

  it('contains LOG_LEVEL', () => {
    expect(content).toContain('LOG_LEVEL')
  })

  it('contains NEXT_PUBLIC_APP_URL', () => {
    expect(content).toContain('NEXT_PUBLIC_APP_URL')
  })

  it('does not contain any real secrets (no non-example values)', () => {
    // All key=value lines should have empty values or example placeholder values
    const valueLines = content
      .split('\n')
      .filter((l) => !l.startsWith('#') && l.includes('='))
      .map((l) => l.split('=').slice(1).join('=').trim())
    // No value should look like a real API key (32+ char alphanumeric strings)
    const suspiciousValues = valueLines.filter((v) => /^[A-Za-z0-9_-]{32,}$/.test(v))
    expect(suspiciousValues).toEqual([])
  })
})

// ---------------------------------------------------------------------------
// vercel.json
// ---------------------------------------------------------------------------

describe('vercel.json', () => {
  const vercelJsonPath = path.join(ROOT, 'vercel.json')

  it('exists', () => {
    expect(fs.existsSync(vercelJsonPath)).toBe(true)
  })

  it('is valid JSON', () => {
    const content = fs.readFileSync(vercelJsonPath, 'utf-8')
    expect(() => JSON.parse(content)).not.toThrow()
  })

  it('specifies nextjs framework', () => {
    const config = JSON.parse(fs.readFileSync(vercelJsonPath, 'utf-8')) as Record<string, unknown>
    expect(config.framework).toBe('nextjs')
  })

  it('specifies a deployment region', () => {
    const config = JSON.parse(fs.readFileSync(vercelJsonPath, 'utf-8')) as Record<string, unknown>
    expect(Array.isArray(config.regions)).toBe(true)
    expect((config.regions as string[]).length).toBeGreaterThan(0)
  })

  it('configures function max duration for chat route', () => {
    const config = JSON.parse(fs.readFileSync(vercelJsonPath, 'utf-8')) as {
      functions?: Record<string, { maxDuration?: number }>
    }
    const chatFn = config.functions?.['src/app/api/chat/route.ts']
    expect(chatFn).toBeDefined()
    expect(typeof chatFn?.maxDuration).toBe('number')
    expect(chatFn!.maxDuration).toBeGreaterThan(10)
  })
})

// ---------------------------------------------------------------------------
// CI workflow
// ---------------------------------------------------------------------------

describe('CI workflow (.github/workflows/ci.yml)', () => {
  const workflowPath = path.join(ROOT, '.github/workflows/ci.yml')
  const content = fs.existsSync(workflowPath) ? fs.readFileSync(workflowPath, 'utf-8') : ''

  it('exists', () => {
    expect(fs.existsSync(workflowPath)).toBe(true)
  })

  it('runs on push to main', () => {
    expect(content).toContain('branches: [main]')
  })

  it('contains npm ci install step', () => {
    expect(content).toContain('npm ci')
  })

  it('contains lint step', () => {
    expect(content).toContain('npm run lint')
  })

  it('contains type-check step', () => {
    expect(content).toContain('npm run type-check')
  })

  it('contains test step', () => {
    expect(content).toContain('npm test')
  })

  it('contains build step', () => {
    expect(content).toContain('npm run build')
  })

  it('uses Node.js 20', () => {
    expect(content).toContain("node-version: '20'")
  })

  it('declares minimal read permissions', () => {
    expect(content).toContain('permissions:')
    expect(content).toContain('contents: read')
  })

  it('caches Next.js build artefacts', () => {
    expect(content).toContain('.next/cache')
  })
})

// ---------------------------------------------------------------------------
// src/instrumentation.ts
// ---------------------------------------------------------------------------

describe('src/instrumentation.ts', () => {
  const instrumentationPath = path.join(ROOT, 'src/instrumentation.ts')
  const content = fs.existsSync(instrumentationPath)
    ? fs.readFileSync(instrumentationPath, 'utf-8')
    : ''

  it('exists', () => {
    expect(fs.existsSync(instrumentationPath)).toBe(true)
  })

  it('exports a register function', () => {
    expect(content).toContain('export async function register')
  })

  it('calls validateStartup', () => {
    expect(content).toContain('validateStartup')
  })

  it('guards on NEXT_RUNTIME=nodejs to avoid edge runtime', () => {
    expect(content).toContain('nodejs')
  })
})

// ---------------------------------------------------------------------------
// next.config.ts — security headers
// ---------------------------------------------------------------------------

describe('next.config.ts — security headers', () => {
  const configPath = path.join(ROOT, 'next.config.ts')
  const content = fs.readFileSync(configPath, 'utf-8')

  it('includes X-Frame-Options header', () => {
    expect(content).toContain('X-Frame-Options')
  })

  it('includes X-Content-Type-Options header', () => {
    expect(content).toContain('X-Content-Type-Options')
  })

  it('includes Referrer-Policy header', () => {
    expect(content).toContain('Referrer-Policy')
  })

  it('exports a headers() function', () => {
    expect(content).toContain('async headers()')
  })
})

// ---------------------------------------------------------------------------
// scripts/validate-deployment.ts
// ---------------------------------------------------------------------------

describe('scripts/validate-deployment.ts', () => {
  const scriptPath = path.join(ROOT, 'scripts/validate-deployment.ts')
  const content = fs.existsSync(scriptPath) ? fs.readFileSync(scriptPath, 'utf-8') : ''

  it('exists', () => {
    expect(fs.existsSync(scriptPath)).toBe(true)
  })

  it('checks the health endpoint', () => {
    expect(content).toContain('/api/health')
  })

  it('checks the chat API', () => {
    expect(content).toContain('/api/chat')
  })

  it('reads DEPLOYMENT_URL from environment', () => {
    expect(content).toContain('DEPLOYMENT_URL')
  })

  it('exits with code 1 on failure', () => {
    expect(content).toContain('process.exit(1)')
  })
})
