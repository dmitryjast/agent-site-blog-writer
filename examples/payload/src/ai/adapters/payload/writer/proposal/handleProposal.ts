import type { Payload } from 'payload'
import { SITE_URL } from '@/lib/site'
import { escapeHtml, sendToOwner } from '@/lib/telegram'
import { ensureWebhook } from '@/lib/telegramUpdates'
import type { WriterArticle } from '@/payload-types'
import { finishAutopilot } from '../approval/autopilotDraft'
import { spanishTime, type Press } from '../approval/messages'
import { sendDraft } from '../approval/sendDraft'
import { claim, findRecord, stopWaiting, type Status } from '../articleRecord'
import { OwnerError } from '../paidModel'
import { writerSettings } from '../settings'
import { findTopics, type SuggestedTopic } from './findTopics'
import { failedMessage, questionMessage, topicsMessage } from './messages'
import { writeDraft, type ChosenTopic } from './writeDraft'

// The first half of the way: from an idea to a draft.
//
//   up to 5 topics (on schedule or after /topics)
//     ├─ 1…5          → one question about the owner's work → the answer (or "without it")
//     │                 → sources, facts, both languages → the draft goes to approval
//     ├─ Other topics → a new search
//     ├─ My own subject → the owner writes it → topics about it
//     └─ Not this time
//
// Autopilot (Settings → AI, only on schedule): the first topic is taken without asking, the
// question waits for the answer some hours, then the article is written without it; the draft
// goes to approval/autopilotDraft.ts. Any other press of the owner switches it off.
//
// The record is the same one that goes through the approval later.

/** The owner may still choose: nothing is running and nothing is written */
const OPEN: Status[] = ['topics', 'subject', 'answer']
export const PROPOSAL: Status[] = ['searching', 'writing', 'dropped', ...OPEN]

export const NO_ANSWER =
  'The owner gave no example. Do not claim any experience, client, project or habit of the company; give the practical advice as advice.'

/** Starts a new round, or shows the topics that still wait for a choice. PAID when it searches */
export async function startProposal(
  payload: Payload,
  scheduledFor?: Date,
  /** Started by the schedule with the autopilot on */
  autopilot = false,
): Promise<void> {
  const slot = scheduledFor?.toISOString()
  const waiting = await payload.find({
    collection: 'writer-articles',
    where: { status: { in: [...OPEN, 'searching', 'writing'] } },
    sort: '-updatedAt',
    limit: 1,
    depth: 0,
  })
  const open = waiting.docs[0]
  if (open) {
    if (slot) await update(payload, open.id, { scheduledFor: slot })
    if (open.status === 'searching' || open.status === 'writing') {
      if (!slot) await sendToOwner('⏳ I am still working on the previous one.')
      return
    }
    if (!(open.topics as unknown[] | null)?.length) {
      // The last search brought nothing: this is a new try, not a reminder
      if (await claim(payload, open, OPEN, 'searching')) await search(payload, open)
      return
    }
    if (autopilot && open.status === 'topics') {
      // Nobody chose last time: the autopilot takes the best of those topics, for free
      const taken = await update(payload, open.id, { autopilot: true })
      await autoChoose(payload, taken)
      return
    }
    // The owner has not chosen yet: a reminder costs nothing, a new search would
    await claim(payload, open, OPEN, 'topics')
    await sendTopics(open, '💡 <b>These topics are still waiting for you</b>')
    return
  }

  const record = await payload.create({
    collection: 'writer-articles',
    data: {
      title: `Topics of ${new Date().toISOString().slice(0, 10)}`,
      status: 'searching',
      version: 1,
      scheduledFor: slot,
      autopilot,
    },
    depth: 0,
  })
  if (!slot) await sendToOwner('🔎 Looking for topics, this takes a minute or two.')
  await search(payload, record)
}

/** Returns the short note shown over the chat */
export async function handleProposalPress(
  payload: Payload,
  record: WriterArticle,
  press: Press,
  site: string,
): Promise<string> {
  if (record.status === 'searching') return 'Looking for topics, one moment.'
  if (record.status === 'writing') return 'The article is being written, a few minutes.'
  if (record.status === 'dropped') return 'Closed. Send /topics to start again.'
  // The owner took over; skipping the question is still the autopilot's own way
  if (record.autopilot && press.action !== 'noanswer') {
    await update(payload, record.id, { autopilot: false, answerBy: null })
  }

  switch (press.action) {
    case 'topic':
      return choose(payload, record, press)

    case 'back':
      if (await claim(payload, press, ['answer', 'subject'], 'topics')) await sendTopics(record)
      return 'Choose a topic.'

    case 'own':
      if (await claim(payload, press, OPEN, 'subject')) {
        await stopWaiting(payload, press.id)
        await sendToOwner(
          '✏️ Write the subject in a few words. I will search for it and suggest several articles.',
        )
      }
      return 'Waiting for your subject.'

    case 'more':
      if (!(await claim(payload, press, OPEN, 'searching'))) return 'One moment.'
      await sendToOwner('🔎 Looking for other topics, this takes a minute or two.')
      await search(payload, record)
      return 'Done.'

    case 'drop':
      await claim(payload, press, OPEN, 'dropped')
      await sendToOwner('👌 No article this time. Send /topics whenever you want new ones.')
      return 'Closed.'

    case 'noanswer':
      await answer(payload, record, NO_ANSWER, site)
      return 'Done.'

    case 'retry':
      if (!(record.topic as unknown as ChosenTopic | null)?.ownerAnswer) return 'Choose a topic.'
      if (!(await claim(payload, press, OPEN, 'writing'))) return 'One moment.'
      await write(payload, press.id, site)
      return 'Done.'

    default:
      return 'Use the newest message.'
  }
}

/** The owner's text: a subject or the answer to the question */
export async function handleProposalText(
  payload: Payload,
  record: WriterArticle,
  text: string,
  site: string,
): Promise<void> {
  if (record.status === 'answer') return answer(payload, record, text, site)
  if (!(await claim(payload, record, ['subject'], 'searching'))) return
  await sendToOwner(`🔎 Looking for topics about “${escapeHtml(text.slice(0, 200))}”.`)
  await search(payload, record, text)
}

/** Work cut off by a restart of the server: the owner is told and can go on */
export async function sendInterrupted(payload: Payload, ids: number[]): Promise<void> {
  for (const id of ids) {
    const record = await findRecord(payload, id)
    if (record) await sendFailed(record, 'The work was interrupted.', 'The server was restarted.')
  }
}

async function choose(payload: Payload, record: WriterArticle, press: Press): Promise<string> {
  const index = press.option ?? -1
  if (!(record.topics as unknown[] | null)?.[index]) return 'No such topic.'
  const topic = await take(payload, record, index)
  if (!topic) return 'One moment.'
  const { html, buttons } = questionMessage(record, topic)
  await sendToOwner(html, buttons)
  return 'One question.'
}

/** The autopilot chooses the first topic, which is the best one after the review */
async function autoChoose(payload: Payload, record: WriterArticle): Promise<void> {
  const autopilot = (await writerSettings(payload)).autopilot
  if (!autopilot || !(record.topics as unknown[] | null)?.length) {
    // Turned off meanwhile, or nothing worth writing: the owner sees the usual message
    const manual = await update(payload, record.id, { autopilot: false })
    return sendTopics(manual)
  }
  const topic = await take(payload, record, 0)
  if (!topic) return
  const answerBy = new Date(Date.now() + autopilot.answerHours * 3_600_000)
  // Read again: the answer is added to the topic just saved, not to the old one
  const chosen = await update(payload, record.id, { answerBy: answerBy.toISOString() })
  if (autopilot.answerHours === 0) {
    await sendToOwner(`🤖 <b>The autopilot chose:</b> ${escapeHtml(topic.title)}`)
    return answer(payload, chosen, NO_ANSWER, SITE_URL)
  }
  const { html, buttons } = questionMessage(record, topic)
  await sendToOwner(
    `🤖 <b>The autopilot chose this topic.</b> Without an answer by ${spanishTime(answerBy)} (Spanish time) the article is written without your experience.

${html}`,
    buttons,
  )
}

/** Remembers the chosen topic and waits for the answer to its question. null = not possible */
async function take(
  payload: Payload,
  record: WriterArticle,
  index: number,
): Promise<ChosenTopic | null> {
  const topics = (record.topics ?? []) as unknown as SuggestedTopic[]
  const chosen = topics[index]
  if (!chosen) return null
  const press = { id: record.id, version: record.version }
  if (!(await claim(payload, press, OPEN, 'answer'))) return null
  await stopWaiting(payload, press.id)
  const { title, angle, category, sources, factsToCheck, ownerQuestion, searchQuery, insight } =
    chosen
  const topic: ChosenTopic = {
    title,
    angle,
    category,
    sources,
    factsToCheck,
    ownerQuestion,
    searchQuery,
    insight,
    ownerAnswer: '',
  }
  // Parts written for a topic chosen earlier must not end up in this article
  await update(payload, press.id, {
    title,
    topic: topic as never,
    facts: null,
    english: null,
    spanish: null,
  })
  return topic
}

/** The owner's answer, or the autopilot going on without one */
export async function answer(
  payload: Payload,
  record: WriterArticle,
  text: string,
  site: string,
): Promise<void> {
  if (!(await claim(payload, record, ['answer'], 'writing'))) return
  const topic = record.topic as unknown as ChosenTopic
  await update(payload, record.id, { topic: { ...topic, ownerAnswer: text } as never })
  await write(payload, record.id, site)
}

async function search(payload: Payload, record: WriterArticle, subject?: string): Promise<void> {
  try {
    const found = await findTopics(payload, record, subject)
    if (found.autopilot) await autoChoose(payload, found)
    else await sendTopics(found)
  } catch (error) {
    await fail(payload, record.id, ['searching'], 'No topics this time.', error)
  }
}

async function write(payload: Payload, id: number, site: string): Promise<void> {
  try {
    await sendToOwner('⏳ Writing: sources, facts, then both languages. About five minutes.')
    const record = await findRecord(payload, id)
    if (!record) return
    const { record: saved, notes } = await writeDraft(payload, record)
    if (saved.autopilot) await finishAutopilot(payload, saved, notes, site)
    else await sendDraft(saved, site, notes)
  } catch (error) {
    await fail(payload, id, ['writing'], 'The article is not ready.', error)
  }
}

async function fail(
  payload: Payload,
  id: number,
  from: Status[],
  what: string,
  error: unknown,
): Promise<void> {
  payload.logger.error({ err: error }, what)
  const record = await findRecord(payload, id)
  if (!record) return
  await claim(payload, record, from, 'topics')
  await update(payload, id, { error: String(error) })
  const reason = error instanceof OwnerError ? error.message : 'The reason is in the server log.'
  await sendFailed(record, what, reason)
}

async function sendTopics(record: WriterArticle, heading?: string): Promise<void> {
  await ensureWebhook()
  const { html, buttons } = topicsMessage(record, heading)
  await sendToOwner(html, buttons)
}

async function sendFailed(record: WriterArticle, what: string, reason: string): Promise<void> {
  await ensureWebhook()
  const { html, buttons } = failedMessage(record, what, reason)
  await sendToOwner(html, buttons)
}

function update(payload: Payload, id: number, data: Partial<WriterArticle>) {
  return payload.update({ collection: 'writer-articles', id, data, depth: 0 })
}
