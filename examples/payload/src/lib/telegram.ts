// Messages to the site owner through the Telegram bot (TELEGRAM_BOT_TOKEN, TELEGRAM_CHAT_ID).
//
// Only ever sends to the one chat in TELEGRAM_CHAT_ID. Anyone can find the bot and write to it:
// incoming messages from other chats are dropped unread (telegramUpdates.ts).
//
// Never throws: a notification must not break what triggered it (a form submit, a scheduled run).
// Without the variables (local development) the message is only written to the log.

import { lookup } from 'node:dns'
import { Agent, fetch } from 'undici'

const TIMEOUT_MS = 10_000
const MAX_LENGTH = 4000 // Telegram's limit is 4096 characters
// Network errors and Telegram's 429/5xx are retried: in production a single
// "fetch failed" lost a message once. Pauses before the 2nd and the 3rd try.
const RETRY_DELAYS_MS = [1_000, 3_000]

// IPv4 only. The hosting server has no working IPv6 ("curl -6 api.telegram.org": couldn't
// connect), and api.telegram.org has both addresses: a connection that picked IPv6 failed
// with "fetch failed". The DNS lookup for this agent returns IPv4 addresses only.
const ipv4Agent = new Agent({
  connect: {
    lookup: (hostname, options, callback) => lookup(hostname, { ...options, family: 4 }, callback),
  },
})

/**
 * The bot in use. Local development has TELEGRAM_TEST_BOT_TOKEN, so nothing done locally ever
 * reaches the working bot; production must not have that variable.
 */
export function botToken(): string | undefined {
  return process.env.TELEGRAM_TEST_BOT_TOKEN || process.env.TELEGRAM_BOT_TOKEN
}

export type Button = { text: string; data: string }

export async function notifyOwner(html: string): Promise<void> {
  await sendToOwner(html)
}

/** A message with optional rows of buttons. Never throws; false = not sent */
export async function sendToOwner(html: string, buttons: Button[][] = []): Promise<boolean> {
  const chatId = process.env.TELEGRAM_CHAT_ID
  if (!botToken() || !chatId) {
    console.info(`Telegram not configured — message not sent:\n${html}`)
    return false
  }
  const sent = await callTelegram('sendMessage', {
    chat_id: chatId,
    text: html.slice(0, MAX_LENGTH),
    parse_mode: 'HTML',
    link_preview_options: { is_disabled: true },
    ...(buttons.length > 0 && {
      reply_markup: {
        inline_keyboard: buttons.map((row) =>
          row.map(({ text, data }) => ({ text, callback_data: data })),
        ),
      },
    }),
  })
  return sent !== null
}

/** One Bot API call with retries. Never throws: null = failed, the reason is in the log */
export async function callTelegram<T = unknown>(
  method: string,
  params: Record<string, unknown>,
  timeoutMs = TIMEOUT_MS,
): Promise<T | null> {
  const token = botToken()
  if (!token) return null

  for (let attempt = 0; ; attempt++) {
    let problem: string
    try {
      const response = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(params),
        signal: AbortSignal.timeout(timeoutMs),
        dispatcher: ipv4Agent,
      })
      if (response.ok) return ((await response.json()) as { result: T }).result ?? (true as T)
      // The body explains the reason ("chat not found", "bot was blocked by the user");
      // the URL is never logged: it contains the token
      problem = `${response.status} ${await response.text()}`
      const retryable = response.status === 429 || response.status >= 500
      if (!retryable) return logFailure(problem, attempt)
    } catch (error) {
      problem = describe(error)
    }

    const delay = RETRY_DELAYS_MS[attempt]
    if (delay === undefined) return logFailure(problem, attempt)
    await new Promise((resolve) => setTimeout(resolve, delay))
  }
}

const MAX_FILE_BYTES = 20 * 1024 * 1024 // Telegram gives bots nothing larger

/** A file the owner sent. Never throws: null = not received, the reason is in the log */
export async function downloadTelegramFile(fileId: string): Promise<Buffer | null> {
  const file = await callTelegram<{ file_path?: string }>('getFile', { file_id: fileId })
  if (!file?.file_path) return null
  try {
    // The address contains the token, so it must not appear in a log
    const response = await fetch(
      `https://api.telegram.org/file/bot${botToken()}/${file.file_path}`,
      {
        signal: AbortSignal.timeout(TIMEOUT_MS * 3),
        dispatcher: ipv4Agent,
      },
    )
    if (!response.ok) throw new Error(`status ${response.status}`)
    const data = Buffer.from(await response.arrayBuffer())
    if (data.length > MAX_FILE_BYTES) throw new Error('the file is too large')
    return data
  } catch (error) {
    console.error(`Telegram file not received: ${describe(error)}`)
    return null
  }
}

function logFailure(problem: string, attempt: number): null {
  console.error(`Telegram message failed after ${attempt + 1} attempt(s): ${problem}`)
  return null
}

// fetch hides the real reason behind "fetch failed": the code (ETIMEDOUT, ECONNRESET,
// EAI_AGAIN, ENETUNREACH…) is in error.cause, sometimes nested once more
function describe(error: unknown): string {
  const parts: string[] = []
  for (let current = error, depth = 0; current && depth < 3; depth++) {
    const { message, code } = current as { message?: string; code?: string }
    parts.push([code, message].filter(Boolean).join(' '))
    current = (current as { cause?: unknown }).cause
  }
  return parts.filter(Boolean).join(' ← ')
}

// Text inserted into a message must not be read as Telegram HTML
export function escapeHtml(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
}
