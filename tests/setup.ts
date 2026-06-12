import { File } from 'buffer'

// Polyfill Web API File for undici compatibility in Node.js < 20
if (typeof (globalThis as Record<string, unknown>).File === 'undefined') {
  ;(globalThis as Record<string, unknown>).File = File
}
