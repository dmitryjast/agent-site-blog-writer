import type { Payload } from 'payload'
import { callTelegram, sendToOwner } from '@/lib/telegram'
import type { OwnerEvent } from '@/lib/telegramUpdates'
import { handleApprovalPress, handlePhoto, handleRemarks } from './approval/handleApproval'
import { readButtonData, type Press } from './approval/messages'
import { findRecord, findWaiting, releaseStale } from './articleRecord'
import {
  handleProposalPress,
  handleProposalText,
  PROPOSAL,
  sendInterrupted,
  startProposal,
} from './proposal/handleProposal'

// Everything the owner does in Telegram comes here and goes to one of the two halves of the
// way: proposal/ (topics → a draft) or approval/ (a draft → the blog).

export async function handleOwnerEvent(
  payload: Payload,
  event: OwnerEvent,
  site: string,
): Promise<void> {
  await sendInterrupted(payload, await releaseStale(payload))

  if (event.kind === 'button') {
    const press = readButtonData(event.data)
    const answer = press ? await handlePress(payload, press, event, site) : undefined
    // Without an answer the button keeps spinning on the phone
    await callTelegram('answerCallbackQuery', { callback_query_id: event.callbackId, text: answer })
    return
  }
  if (event.kind === 'command') return startProposal(payload)

  const record = await findWaiting(payload)
  if (!record && (await isBusy(payload))) {
    // Without this the owner believes their answer went into the article being written
    await sendToOwner(
      '⏳ An article is being written right now, so this message was not used. When the draft arrives, press “Edit” and send it there.',
    )
  } else if (!record) {
    await sendToOwner(
      event.kind === 'photo'
        ? 'To use a photo as a cover, press “Cover” under a draft first.'
        : 'To change an article, press “Edit” under its draft first. For new topics send /topics.',
    )
  } else if (record.status === 'photo') {
    if (event.kind === 'photo') await handlePhoto(payload, record, event.fileId, site)
    else await sendToOwner('I am waiting for a photo for the cover. Press “Cancel” to go back.')
  } else if (event.kind !== 'text') {
    await sendToOwner('Please send it as text.')
  } else if (record.status === 'editing') {
    await handleRemarks(payload, record, event.text, site)
  } else {
    await handleProposalText(payload, record, event.text, site)
  }
}

/** Returns the short note shown over the chat */
async function handlePress(
  payload: Payload,
  press: Press,
  { messageId }: { messageId?: number },
  site: string,
): Promise<string> {
  const record = await findRecord(payload, press.id)
  if (!record) return 'This article no longer exists.'
  if (record.status === 'published') return 'Already published.'
  if (record.version !== press.version) return 'An old version: use the newest message.'
  return PROPOSAL.includes(record.status)
    ? handleProposalPress(payload, record, press, site)
    : handleApprovalPress(payload, record, press, messageId, site)
}

async function isBusy(payload: Payload): Promise<boolean> {
  const { totalDocs } = await payload.count({
    collection: 'writer-articles',
    where: { status: { in: ['searching', 'writing', 'revising'] } },
  })
  return totalDocs > 0
}
