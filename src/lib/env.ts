import { z } from 'zod'

const EnvSchema = z.object({
  GEMINI_API_KEY: z.string().min(1, 'GEMINI_API_KEY is required'),
  QDRANT_URL: z
    .string()
    .url('QDRANT_URL must be a valid URL (e.g. https://your-cluster.qdrant.io)')
    .default('http://localhost:6333'),
  QDRANT_API_KEY: z.string().optional(),
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  LOG_LEVEL: z.enum(['debug', 'info', 'warn', 'error']).default('info'),
  NEXT_PUBLIC_APP_URL: z.string().optional(),
})

export type Env = z.infer<typeof EnvSchema>

export function validateEnv(): Env {
  const result = EnvSchema.safeParse(process.env)
  if (!result.success) {
    const errors = result.error.errors
      .map((e) => `  ${e.path.join('.')}: ${e.message}`)
      .join('\n')
    throw new Error(`Environment validation failed:\n${errors}`)
  }
  return result.data
}

export function getEnvErrors(): string[] {
  const result = EnvSchema.safeParse(process.env)
  if (result.success) return []
  return result.error.errors.map((e) => `${e.path.join('.')}: ${e.message}`)
}

export function validateStartup(): void {
  if (process.env.NODE_ENV === 'test') return

  const result = EnvSchema.safeParse(process.env)
  if (!result.success) {
    const errors = result.error.errors
      .map((e) => `  ${e.path.join('.')}: ${e.message}`)
      .join('\n')
    const message = `[env] Startup environment validation failed:\n${errors}`

    if (process.env.NODE_ENV === 'production') {
      throw new Error(message)
    } else {
      console.warn(message)
    }
  }
}
