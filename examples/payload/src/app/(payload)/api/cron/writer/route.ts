import { timingSafeEqual } from 'node:crypto'
import config from '@payload-config'
import { after } from 'next/server'
import { getPayload } from 'payload'
import { runSchedule } from '@/ai/adapters/payload/writer/runSchedule'

// Wakes the article agent: POST with "Authorization: Bearer <CRON_SECRET>", every hour. When it
// really starts is set in Settings → AI → Article agent.
//
// The answer comes back at once and the work goes on after it (`after()`), like the audit queue.

export const dynamic = 'force-dynamic'

export async function POST(request: Request): Promise<Response> {
  const secret = process.env.CRON_SECRET
  if (!secret) return Response.json({ error: 'Cron is not configured' }, { status: 503 })
  if (!isAuthorized(request.headers.get('authorization'), secret)) {
    return Response.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const payload = await getPayload({ config })
  after(async () => {
    try {
      const result = await runSchedule(payload)
      payload.logger.info({ result }, 'Article schedule')
    } catch (error) {
      payload.logger.error({ err: error }, 'Article schedule failed')
    }
  })
  return Response.json({ started: true }, { status: 202 })
}

// Constant-time comparison, so the secret cannot be guessed from response timing
function isAuthorized(header: string | null, secret: string): boolean {
  const given = Buffer.from(header ?? '')
  const expected = Buffer.from(`Bearer ${secret}`)
  return given.length === expected.length && timingSafeEqual(given, expected)
}
