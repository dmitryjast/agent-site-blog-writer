import { sendToOwner } from '@/lib/telegram'
import { ensureWebhook } from '@/lib/telegramUpdates'
import type { WriterArticle } from '@/payload-types'
import { readState } from '../articleRecord'
import { draftMessage } from './messages'

/** Shows the draft to the owner: links to both languages, "Publish" and "Edit" */
export async function sendDraft(
  record: WriterArticle,
  site: string,
  notes: string[] = [],
  /** Autopilot: when it goes live by itself */
  { publishAt }: { publishAt?: Date } = {},
): Promise<boolean> {
  const postId = typeof record.post === 'object' ? record.post?.id : record.post
  if (!postId) throw new Error(`Article ${record.id} has no post`)
  await ensureWebhook()
  const { html, buttons } = draftMessage(record, {
    postId,
    spanishTitle: readState(record).spanish.title,
    site,
    notes,
    publishAt,
  })
  return sendToOwner(html, buttons)
}
