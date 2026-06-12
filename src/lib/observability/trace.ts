export function generateTraceId(): string {
  const ts = Date.now().toString(36)
  const rand = Math.random().toString(36).slice(2, 9)
  return `${ts}-${rand}`
}

export function maskIp(ip: string): string {
  if (!ip || ip === 'unknown') return 'unknown'

  // IPv4: mask last two octets (1.2.3.4 → 1.2.x.x)
  const ipv4 = ip.match(/^(\d{1,3})\.(\d{1,3})\.\d{1,3}\.\d{1,3}$/)
  if (ipv4) return `${ipv4[1]}.${ipv4[2]}.x.x`

  // IPv6: keep first 4 groups, mask the rest
  const parts = ip.split(':')
  if (parts.length >= 4) {
    return parts.slice(0, 4).join(':') + ':xxxx:xxxx:xxxx:xxxx'
  }

  return 'masked'
}
