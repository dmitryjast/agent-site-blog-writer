import { createHmac, timingSafeEqual } from 'node:crypto'
import { SITE_URL } from './seo'
import { botToken, callTelegram } from './telegram'

// Incoming side of the bot: button presses and messages from the owner.
//
// The webhook address is open to the whole internet, so two things are checked: the secret
// header (only Telegram knows it) and the sender (only the owner's private chat). Everything
// else is dropped without an answer.

export type OwnerEvent =
  | { kind: 'button'; data: string; callbackId: string; messageId?: number }
  | { kind: 'text'; text: string }
  | { kind: 'command'; name: 'topics' }
  | { kind: 'photo'; fileId: string }
  | { kind: 'unsupported' } // a voice message, a sticker…

type Chat = { id: number; type: string }
type Update = {
  message?: {
    chat?: Chat
    from?: { id: number }
    text?: string
    /** The same photo in several sizes, the largest is the last */
    photo?: { file_id: string }[]
    /** A picture sent "as a file" */
    document?: { file_id: string; mime_type?: string }
  }
  callback_query?: {
    id: string
    from?: { id: number }
    data?: string
    message?: { message_id: number; chat?: Chat }
  }
}

/** What the owner did; null = not the owner, or nothing to react to */
export function readOwnerEvent(
  update: unknown,
  ownerId = process.env.TELEGRAM_CHAT_ID,
): OwnerEvent | null {
  if (!ownerId || !update || typeof update !== 'object') return null
  const { message, callback_query: press } = update as Update

  const isOwner = (chat?: Chat, from?: { id: number }) =>
    chat?.type === 'private' && String(chat.id) === ownerId && String(from?.id) === ownerId

  if (press) {
    if (!isOwner(press.message?.chat, press.from) || !press.data) return null
    const { id, data, message: under } = press
    return { kind: 'button', data, callbackId: id, messageId: under?.message_id }
  }
  if (!message || !isOwner(message.chat, message.from)) return null
  if (message.text === undefined) {
    const { photo, document } = message
    const file = photo?.at(-1) ?? (document?.mime_type?.startsWith('image/') ? document : undefined)
    return file ? { kind: 'photo', fileId: file.file_id } : { kind: 'unsupported' }
  }
  if (/^\/topics(@\w+)?\s*$/.test(message.text)) return { kind: 'command', name: 'topics' }
  return message.text.startsWith('/') ? null : { kind: 'text', text: message.text }
}

// Derived from PAYLOAD_SECRET, so there is no one more variable to keep on the server
function webhookSecret(): string {
  const secret = process.env.PAYLOAD_SECRET
  if (!secret) throw new Error('PAYLOAD_SECRET is not set')
  return createHmac('sha256', `${secret}:telegram-webhook`).update('v1').digest('base64url')
}

export function isFromTelegram(header: string | null): boolean {
  const given = Buffer.from(header ?? '')
  const expected = Buffer.from(webhookSecret())
  return given.length === expected.length && timingSafeEqual(given, expected)
}

export const ALLOWED_UPDATES = ['message', 'callback_query']

/** The command appears in the menu of the bot */
export function registerCommands(): Promise<unknown> {
  return callTelegram('setMyCommands', {
    commands: [{ command: 'topics', description: 'Suggest topics for an article' }],
  })
}

let registered = false

/**
 * Tells Telegram where to send button presses. Called before a message with buttons, so there is
 * nothing to set up on the server by hand. Production only: a local run, even of a production
 * build, has the test bot and reads its updates with scripts/telegram-poll.ts.
 */
export async function ensureWebhook(): Promise<void> {
  if (registered || process.env.NODE_ENV !== 'production') return
  if (process.env.TELEGRAM_TEST_BOT_TOKEN || !botToken()) return
  const done = await callTelegram('setWebhook', {
    url: `${SITE_URL}/api/telegram`,
    secret_token: webhookSecret(),
    allowed_updates: ALLOWED_UPDATES,
    max_connections: 1, // one owner: updates come one after another
  })
  registered = done !== null
  if (registered) await registerCommands()
}
