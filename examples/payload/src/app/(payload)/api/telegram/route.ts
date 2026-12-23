import config from '@payload-config'
import { after } from 'next/server'
import { getPayload } from 'payload'
import { handleOwnerEvent } from '@/ai/adapters/payload/writer/handleOwnerEvent'
import { SITE_URL } from '@/lib/site'
import { isFromTelegram, readOwnerEvent } from '@/lib/telegramUpdates'

// Telegram webhook: the owner's button presses and messages (registered by ensureWebhook).
//
// Answers at once and works after the response: an edit takes a minute or two, and Telegram
// sends an update again when it waits too long for an answer.

export const dynamic = 'force-dynamic'

export async function POST(request: Request): Promise<Response> {
  if (!isFromTelegram(request.headers.get('x-telegram-bot-api-secret-token'))) {
    return Response.json({ error: 'Unauthorized' }, { status: 401 })
  }
  const event = readOwnerEvent(await request.json().catch(() => null))
  if (event) {
    const payload = await getPayload({ config })
    after(async () => {
      try {
        await handleOwnerEvent(payload, event, SITE_URL)
      } catch (error) {
        payload.logger.error({ err: error }, 'Telegram event failed')
      }
    })
  }
  // Also for strangers: an error would only make Telegram send the same update again
  return Response.json({ ok: true })
}
