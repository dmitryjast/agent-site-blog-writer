import type { Payload } from 'payload'
import type { WriterArticle } from '@/payload-types'
import { cancelTimer, publishByItself } from './approval/autopilotDraft'
import { answer, NO_ANSWER } from './proposal/handleProposal'
import { writerSettings } from './settings'

// The autopilot's hourly round, from the cron: questions nobody answered in time are skipped,
// drafts whose time has come go live. Starting a new round is the schedule's job.

export async function runAutopilot(payload: Payload, now: Date, site: string): Promise<void> {
  const due = (status: WriterArticle['status'], field: 'answerBy' | 'publishAt') =>
    payload.find({
      collection: 'writer-articles',
      where: {
        autopilot: { equals: true },
        status: { equals: status },
        [field]: { less_than_equal: now.toISOString() },
      },
      depth: 0,
      pagination: false,
    })

  const autopilot = (await writerSettings(payload)).autopilot
  // Both lists first: a draft written in this round waits for its own time
  const [unanswered, ready] = await Promise.all([
    due('answer', 'answerBy'),
    due('review', 'publishAt'),
  ])
  for (const record of unanswered.docs) {
    // Turned off meanwhile: the question simply waits for the owner, as any other
    if (autopilot) await answer(payload, record, NO_ANSWER, site)
  }
  for (const record of ready.docs) {
    if (autopilot) await publishByItself(payload, record, site)
    else await cancelTimer(payload, record, site)
  }
}
