import { createHmac, timingSafeEqual } from 'crypto'

// Secret links to unpublished posts: /preview/<post id>-<expires>-<signature>.
// Nothing is stored: the link carries the post and the expiry time, and the signature proves that
// the site made it. Changing either makes it invalid. No dots in the token: src/proxy.ts skips
// paths with a dot, and the page would lose its language.

const DAY_MS = 24 * 60 * 60 * 1000
export const PREVIEW_DAYS = 7

function sign(payload: string): Buffer {
  const secret = process.env.PAYLOAD_SECRET
  if (!secret) throw new Error('PAYLOAD_SECRET is not set')
  return createHmac('sha256', `${secret}:post-preview`).update(payload).digest()
}

export function createPreviewToken(postId: number, now = Date.now()): string {
  const payload = `${postId}-${(now + PREVIEW_DAYS * DAY_MS).toString(36)}`
  return `${payload}-${sign(payload).toString('base64url')}`
}

/** The post the link opens and until when; null = made up, changed or expired */
export function readPreviewToken(
  token: string,
  now = Date.now(),
): { postId: number; expires: Date } | null {
  const [, payload, id, expires, signature] =
    /^((\d{1,10})-([0-9a-z]{1,10}))-([\w-]{43})$/.exec(token) ?? []
  if (!payload) return null
  const [given, expected] = [Buffer.from(signature, 'base64url'), sign(payload)]
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null

  const until = parseInt(expires, 36)
  return until > now ? { postId: Number(id), expires: new Date(until) } : null
}
