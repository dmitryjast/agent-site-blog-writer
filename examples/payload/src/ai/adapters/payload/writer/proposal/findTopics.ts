import type { Payload } from 'payload'
import { DEFAULT_MODEL } from 'agent-site-blog-writer'
import {
  planQueries,
  searchNews,
  suggestTopics,
  type EarlierIdea,
  type NewsSource,
  type Topic,
} from 'agent-site-blog-writer'
import type { WriterArticle } from '@/payload-types'
import { addSpend } from '../articleRecord'
import { collectBlog } from '../collectBlog'
import { companyProfile } from '../company'
import { OwnerError, paidModel } from '../paidModel'
import { writerSettings } from '../settings'
import { WATCHLIST } from '../sources'

const REMEMBER_DAYS = 90

/** A suggested topic with its sources written out: the notes they came from are not kept */
export type SuggestedTopic = Omit<Topic, 'sourceIds'> & {
  sources: Pick<NewsSource, 'url' | 'title' | 'kind'>[]
}

/** Searches the news (or the owner's subject) and saves up to 5 topics into the record. PAID */
export async function findTopics(
  payload: Payload,
  record: WriterArticle,
  subject?: string,
): Promise<WriterArticle> {
  const config = await paidModel(payload, DEFAULT_MODEL)
  const { audience, directions, explainIn, avoid, model } = await writerSettings(payload)
  const now = new Date()

  const plan = subject ? await planQueries({ subject, audience, now }, config) : null
  if (plan) await addSpend(payload, record.id, 'topics', [plan.usage], config.model)
  const research = await searchNews(
    {
      directions,
      audience,
      avoid,
      watchlist: WATCHLIST,
      subject,
      queries: plan?.queries.map((item) => item.query),
      now,
    },
    config,
  )
  await addSpend(
    payload,
    record.id,
    'topics',
    [research.usage],
    config.model,
    research.queries.length,
  )

  const { posts, categories } = await collectBlog(payload)
  // Choosing is where the quality of the list is decided: the writing model, not the cheap one
  const editor = await paidModel(payload, model)
  const { topics, usage } = await suggestTopics(
    {
      findings: research,
      company: await companyProfile(payload),
      avoid,
      posts,
      // The owner's own subject may well be an idea they passed over before
      earlier: subject ? [] : await offeredBefore(payload, now),
      categories,
      audience,
      explainIn,
      now,
      subject,
    },
    editor,
  )
  if (usage) await addSpend(payload, record.id, 'topics', [usage], editor.model)
  if (topics.length === 0) {
    throw new OwnerError('Nothing worth an article was found this time.')
  }

  const sources = new Map(research.sources.map((source) => [source.id, source]))
  const suggested: SuggestedTopic[] = topics.map(({ sourceIds, ...topic }) => ({
    ...topic,
    sources: sourceIds.flatMap((id) => {
      const source = sources.get(id)
      return source ? [{ url: source.url, title: source.title, kind: source.kind }] : []
    }),
  }))
  const offered: EarlierIdea[] = [
    ...((record.offered ?? []) as EarlierIdea[]),
    ...suggested.map(({ title, angle }) => ({ title, angle })),
  ]
  return payload.update({
    collection: 'writer-articles',
    id: record.id,
    data: {
      topics: suggested,
      offered,
      status: 'topics',
      // The buttons under an earlier list would choose from the new one
      version: record.version + 1,
      error: null,
    },
    depth: 0,
  })
}

/** What the owner has already seen lately: nobody wants the same idea every week */
async function offeredBefore(payload: Payload, now: Date): Promise<EarlierIdea[]> {
  const since = new Date(now.getTime() - REMEMBER_DAYS * 86_400_000).toISOString()
  const { docs } = await payload.find({
    collection: 'writer-articles',
    where: { createdAt: { greater_than: since } },
    select: { offered: true },
    pagination: false,
    depth: 0,
  })
  return docs.flatMap((doc) => (doc.offered ?? []) as EarlierIdea[])
}
