import type { Payload } from 'payload'
import { escapeHtml, sendToOwner } from '@/lib/telegram'
import type { WriterArticle } from '@/payload-types'
import { claim, findRecord } from '../articleRecord'
import { writerSettings, type AutopilotCover } from '../settings'
import { changeCover } from './changeCover'
import { findPost, publishDraft } from './publishDraft'
import { sendDraft } from './sendDraft'

// The second half of the autopilot: a written draft gets its cover and goes live by itself,
// but only when the checks left nothing to look at, and only after the owner had time to stop
// it. Any press of the owner on the draft hands it back to the ordinary approval.

const HOUR_MS = 3_600_000

/** A draft of the autopilot has just been written. Never throws: the draft is already saved */
export async function finishAutopilot(
  payload: Payload,
  record: WriterArticle,
  notes: string[],
  site: string,
): Promise<void> {
  const autopilot = (await writerSettings(payload)).autopilot
  // Turned off meanwhile: the owner approves it as any other draft
  if (!autopilot) return handBack(payload, record, site, notes)

  let saved = record
  if (autopilot.cover !== 'none') saved = await addCover(payload, record, autopilot.cover)

  if (notes.length > 0) {
    return handBack(
      payload,
      saved,
      site,
      notes,
      '🤖 Autopilot did not publish: the checks left remarks. The draft waits for you.',
    )
  }
  const publishAt = new Date(Date.now() + autopilot.publishAfterHours * HOUR_MS)
  saved = await payload.update({
    collection: 'writer-articles',
    id: saved.id,
    data: { publishAt: publishAt.toISOString() },
    depth: 0,
  })
  if (autopilot.publishAfterHours === 0) return publishByItself(payload, saved, site)
  await sendDraft(saved, site, [], { publishAt })
}

/** Goes live now: the time has come and nobody stopped it */
export async function publishByItself(
  payload: Payload,
  record: WriterArticle,
  site: string,
): Promise<void> {
  if (!(await claim(payload, record, ['review'], 'published'))) return
  const postId = typeof record.post === 'object' ? record.post?.id : record.post
  const post = postId ? await findPost(payload, postId) : null
  if (!post || post._status !== 'draft') {
    // Published or deleted in the admin meanwhile: nothing left to do
    await clearTimer(payload, record.id)
    return
  }
  try {
    const { en, es } = await publishDraft(payload, post.id, site)
    await clearTimer(payload, record.id)
    await sendToOwner(
      `✅ <b>Published by the autopilot</b>\n\n${escapeHtml(record.title)}\n\nEN: ${en}\nES: ${es}`,
    )
  } catch (error) {
    payload.logger.error({ err: error }, 'Autopilot did not publish')
    await claim(payload, record, ['published'], 'review')
    await handBack(
      payload,
      record,
      site,
      [],
      '❌ The autopilot could not publish this draft. The reason is in the server log; it waits for you.',
    )
  }
}

/**
 * The owner pressed a button of the draft: from now on it waits for them. Returns true when
 * there was a timer to stop.
 */
export async function stopAutopilot(payload: Payload, record: WriterArticle): Promise<boolean> {
  if (!record.autopilot && !record.publishAt) return false
  await payload.update({
    collection: 'writer-articles',
    id: record.id,
    data: { autopilot: false, publishAt: null, answerBy: null },
    depth: 0,
  })
  return Boolean(record.publishAt)
}

/** The autopilot was turned off while a draft waited for its time */
export async function cancelTimer(payload: Payload, record: WriterArticle, site: string) {
  const fresh = await findRecord(payload, record.id)
  if (fresh) {
    await handBack(
      payload,
      fresh,
      site,
      [],
      '🤖 The autopilot was turned off, so this draft was not published. It waits for you.',
    )
  }
}

async function addCover(
  payload: Payload,
  record: WriterArticle,
  kind: Exclude<AutopilotCover, 'none'>,
): Promise<WriterArticle> {
  const postId = typeof record.post === 'object' ? record.post?.id : record.post
  const post = postId ? await findPost(payload, postId) : null
  if (!post) return record
  try {
    return await changeCover(payload, record, post, { kind })
  } catch (error) {
    // A generated picture can fail (no key, the image model down): the pattern always works
    payload.logger.error({ err: error }, 'Autopilot cover failed')
    if (kind === 'pattern') return record
    return changeCover(payload, record, post, { kind: 'pattern' }).catch(() => record)
  }
}

async function handBack(
  payload: Payload,
  record: WriterArticle,
  site: string,
  notes: string[],
  heading?: string,
): Promise<void> {
  await clearTimer(payload, record.id)
  if (heading) await sendToOwner(heading)
  const fresh = (await findRecord(payload, record.id)) ?? record
  await sendDraft(fresh, site, notes)
}

function clearTimer(payload: Payload, id: number) {
  return payload.update({
    collection: 'writer-articles',
    id,
    data: { autopilot: false, publishAt: null },
    depth: 0,
  })
}
