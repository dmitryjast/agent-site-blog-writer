import type { Payload } from 'payload'

// The monthly AI budget (Settings → AI) is shared by every AI feature of the site.
// What was spent is summed from the rows themselves (each article stores the cost of every
// step), so there is no separate counter that could drift.

/** One paid step of an article (`spend` of writer-articles) */
export type SpendEntry = { at: string; what: string; costUsd: number }

/** Start of the current calendar month, UTC */
export function startOfMonthUtc(now = new Date()): Date {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1))
}

/** USD spent on articles this calendar month: from the search for topics to the last edit */
export async function monthArticleSpendUsd(payload: Payload): Promise<number> {
  const since = startOfMonthUtc().toISOString()
  const { docs } = await payload.find({
    collection: 'writer-articles',
    where: { updatedAt: { greater_than_equal: since } },
    select: { spend: true },
    pagination: false,
    depth: 0,
  })
  // An article can be edited in a later month than it was written: its costs are dated one by one
  return docs
    .flatMap((article) => (article.spend ?? []) as SpendEntry[])
    .filter((entry) => entry.at >= since)
    .reduce((total, entry) => total + entry.costUsd, 0)
}

/**
 * USD spent on AI this calendar month (UTC). Only articles here: add the costs of your other AI
 * features (each row that stores its own cost), so that one budget covers them all.
 */
export async function monthSpendUsd(payload: Payload): Promise<number> {
  return monthArticleSpendUsd(payload)
}
