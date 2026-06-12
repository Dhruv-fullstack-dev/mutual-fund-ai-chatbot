import { chromium, type Browser, type BrowserContext } from 'playwright'
import { logger } from '../logger'

export interface BrowserSession {
  browser: Browser
  context: BrowserContext
  close: () => Promise<void>
}

export async function createBrowserSession(headless = true): Promise<BrowserSession> {
  const browser = await chromium.launch({ headless })

  const context = await browser.newContext({
    userAgent:
      'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
    locale: 'en-IN',
    timezoneId: 'Asia/Kolkata',
    viewport: { width: 1280, height: 900 },
    extraHTTPHeaders: {
      'Accept-Language': 'en-IN,en;q=0.9',
      'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
    },
  })

  logger.info('Browser session created')

  return {
    browser,
    context,
    close: async () => {
      await context.close()
      await browser.close()
      logger.info('Browser session closed')
    },
  }
}

export async function fetchPageHtml(
  context: BrowserContext,
  url: string,
  waitMs = 2000,
): Promise<{ html: string; status: number }> {
  const page = await context.newPage()
  let status = 0

  try {
    const response = await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 30000 })
    status = response?.status() ?? 0

    // Wait for JS-rendered content
    await page.waitForTimeout(waitMs)

    const html = await page.content()
    return { html, status }
  } finally {
    await page.close()
  }
}
