import type { Payload } from 'payload'
import { SITE_URL } from '@/lib/site'
import { ensureWebhook } from '@/lib/telegramUpdates'
import { releaseStale } from './articleRecord'
import { runAutopilot } from './autopilot'
import { sendInterrupted, startProposal } from './proposal/handleProposal'
import { dueSlot } from './schedule'
import { writerSettings } from './settings'

export type ScheduleResult = 'off' | 'not now' | 'already done' | 'started'

/** One wake-up by cron, every hour. Suggests topics when their time in Settings → AI has come */
export async function runSchedule(payload: Payload, now = new Date()): Promise<ScheduleResult> {
  // Also when the schedule is off: the command /topics needs the webhook
  await ensureWebhook()
  await sendInterrupted(payload, await releaseStale(payload))
  // Every hour: deadlines of the autopilot do not wait for the next scheduled day
  await runAutopilot(payload, now, SITE_URL)

  const settings = await writerSettings(payload)
  if (!settings.enabled) return 'off'
  const slot = dueSlot(settings, now)
  if (!slot) return 'not now'

  const isDone = async () => {
    const { totalDocs } = await payload.count({
      collection: 'writer-articles',
      where: { scheduledFor: { equals: slot.toISOString() } },
    })
    return totalDocs > 0
  }
  if (await isDone()) return 'already done'
  try {
    await startProposal(payload, slot, settings.autopilot !== null)
  } catch (error) {
    // Two calls at once: the unique index let only the other one through
    if (await isDone()) return 'already done'
    throw error
  }
  return 'started'
}
