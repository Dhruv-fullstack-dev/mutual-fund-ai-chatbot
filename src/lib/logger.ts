type LogLevel = 'debug' | 'info' | 'warn' | 'error'

interface LogEntry {
  timestamp: string
  level: LogLevel
  message: string
  data?: Record<string, unknown>
}

const LEVEL_PRIORITY: Record<LogLevel, number> = {
  debug: 0,
  info: 1,
  warn: 2,
  error: 3,
}

// Cached at module initialisation to avoid reading process.env on every log call
const CONFIGURED_LEVEL: LogLevel = (() => {
  const env = process.env.LOG_LEVEL as LogLevel | undefined
  return env && env in LEVEL_PRIORITY ? env : 'info'
})()

function formatEntry(entry: LogEntry): string {
  const base = `[${entry.timestamp}] ${entry.level.toUpperCase()} ${entry.message}`
  if (entry.data && Object.keys(entry.data).length > 0) {
    return `${base} ${JSON.stringify(entry.data)}`
  }
  return base
}

function log(level: LogLevel, message: string, data?: Record<string, unknown>): void {
  if (LEVEL_PRIORITY[level] < LEVEL_PRIORITY[CONFIGURED_LEVEL]) return

  const entry: LogEntry = {
    timestamp: new Date().toISOString(),
    level,
    message,
    data,
  }

  const line = formatEntry(entry)
  if (level === 'error' || level === 'warn') {
    console.error(line)
  } else {
    console.log(line)
  }
}

export const logger = {
  debug: (message: string, data?: Record<string, unknown>) => log('debug', message, data),
  info: (message: string, data?: Record<string, unknown>) => log('info', message, data),
  warn: (message: string, data?: Record<string, unknown>) => log('warn', message, data),
  error: (message: string, data?: Record<string, unknown>) => log('error', message, data),
}

export function createRequestLogger(traceId: string) {
  return {
    debug: (message: string, data?: Record<string, unknown>) =>
      log('debug', message, { trace_id: traceId, ...data }),
    info: (message: string, data?: Record<string, unknown>) =>
      log('info', message, { trace_id: traceId, ...data }),
    warn: (message: string, data?: Record<string, unknown>) =>
      log('warn', message, { trace_id: traceId, ...data }),
    error: (message: string, data?: Record<string, unknown>) =>
      log('error', message, { trace_id: traceId, ...data }),
  }
}
