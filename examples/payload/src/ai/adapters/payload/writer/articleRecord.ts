import type { LanguageModelUsage } from 'ai'
import type { Payload } from 'payload'
import { estimateCostUsd } from 'agent-site-blog-writer'
import type { Article, Fact } from 'agent-site-blog-writer'
import type { Post, WriterArticle } from '@/payload-types'
import type { SpendEntry } from '../budget'
import type { ArticleTopic } from './articleContext'

// Reading and changing a writer-articles row.

const COLLECTION = 'writer-articles'
const STALE_MINUTES = 15 // working longer than this without a result = the process was stopped
const USD_PER_SEARCH = 0.01 // Anthropic web search: $10 per 1,000

export type Status = WriterArticle['status']

export type ArticleState = {
  topic: ArticleTopic
  facts: Fact[]
  /** Both texts with fact ids in the links */
  english: Article
  spanish: Article
}

/**
 * Moves an article from one status to another in a single database step. false = it was not in
 * the expected status or version: a second press of the same button, an update that Telegram
 * sent twice, or a button under an old message. So nothing is published or paid for twice.
 */
export async function claim(
  payload: Payload,
  { id, version }: { id: number; version: number },
  from: Status[],
  to: Status,
): Promise<boolean> {
  const { rowCount } = await payload.db.pool.query(
    `UPDATE writer_articles SET status = $1::enum_writer_articles_status, updated_at = now()
     WHERE id = $2 AND version = $3 AND status::text = ANY($4::text[])`,
    [to, id, version, from],
  )
  return rowCount === 1
}

/**
 * Work cut off by a restart must not block the article forever. Returns the articles that were
 * being prepared: their owner has no message with buttons to go on from.
 */
export async function releaseStale(payload: Payload): Promise<number[]> {
  const { rows } = await payload.db.pool.query<{ id: number; status: Status }>(
    `UPDATE writer_articles SET updated_at = now(),
       status = (CASE WHEN status = 'revising' THEN 'review' ELSE 'topics' END)::enum_writer_articles_status
     WHERE status IN ('revising', 'searching', 'writing')
       AND updated_at < now() - make_interval(mins => $1)
     RETURNING id, status`,
    [STALE_MINUTES],
  )
  return rows.filter((row) => row.status === 'topics').map((row) => row.id)
}

/** Only one article at a time waits for the owner's text or photo */
export async function stopWaiting(payload: Payload, id: number): Promise<void> {
  await payload.db.pool.query(
    `UPDATE writer_articles SET updated_at = now(),
       status = (CASE WHEN status IN ('editing', 'photo') THEN 'review' ELSE 'topics' END)::enum_writer_articles_status
     WHERE status IN ('editing', 'photo', 'subject', 'answer') AND id <> $1`,
    [id],
  )
}

export function findRecord(payload: Payload, id: number): Promise<WriterArticle | null> {
  return payload.findByID({ collection: COLLECTION, id, depth: 0, disableErrors: true })
}

/** The article the owner is about to send something for: edits, a photo, a subject, an answer */
export async function findWaiting(payload: Payload): Promise<WriterArticle | null> {
  const { docs } = await payload.find({
    collection: COLLECTION,
    where: { status: { in: ['editing', 'photo', 'subject', 'answer'] } },
    sort: '-updatedAt',
    limit: 1,
    depth: 0,
  })
  return docs[0] ?? null
}

/** Adds a paid step. Called right after each model call: a later failure must not hide its cost */
export async function addSpend(
  payload: Payload,
  id: number,
  what: string,
  usage: LanguageModelUsage[],
  model: string,
  searches = 0,
  /** Billed per item, not per token: a generated picture */
  extraUsd = 0,
): Promise<void> {
  const record = await findRecord(payload, id)
  const costUsd = usage.reduce(
    (sum, item) => sum + estimateCostUsd(item, model),
    searches * USD_PER_SEARCH + extraUsd,
  )
  const entry: SpendEntry = { at: new Date().toISOString(), what, costUsd }
  const spend = [...((record?.spend ?? []) as SpendEntry[]), entry]
  await payload.update({
    collection: COLLECTION,
    id,
    data: { spend, costUsd: total(spend) },
    depth: 0,
  })
}

/**
 * Remembers the agent's texts for a draft just saved to Posts and sets the article back to
 * "waiting for approval" with a new version number, which switches off the older buttons.
 */
export async function saveRecord(
  payload: Payload,
  postId: number,
  state: ArticleState,
  /** id: the record exists since its topics were suggested and gets its post now */
  extra: { id?: number; remarks?: string; spend?: SpendEntry[] } = {},
): Promise<WriterArticle> {
  const [post, existing] = await Promise.all([
    payload.findByID({ collection: 'posts', id: postId, depth: 0 }),
    payload.find({
      collection: COLLECTION,
      where: extra.id ? { id: { equals: extra.id } } : { post: { equals: postId } },
      limit: 1,
      depth: 0,
    }),
  ])
  const record = existing.docs[0]
  const data = {
    ...state,
    post: postId,
    title: state.english.title,
    status: 'review' as const,
    version: (record?.version ?? 0) + 1,
    postSavedAt: post.updatedAt,
    error: null,
    ...(extra.remarks
      ? { remarks: [record?.remarks, extra.remarks].filter(Boolean).join('\n\n---\n\n') }
      : {}),
    ...(!record && extra.spend ? { spend: extra.spend, costUsd: total(extra.spend) } : {}),
  }
  return record
    ? payload.update({ collection: COLLECTION, id: record.id, data, depth: 0 })
    : payload.create({ collection: COLLECTION, data, depth: 0 })
}

/** After a change of the cover: the older buttons are switched off here too */
export async function saveCover(
  payload: Payload,
  record: WriterArticle,
  before: Post,
  cover: number | null,
): Promise<WriterArticle> {
  const post = await payload.findByID({
    collection: 'posts',
    id: before.id,
    draft: true,
    depth: 0,
  })
  return payload.update({
    collection: COLLECTION,
    id: record.id,
    data: {
      cover,
      status: 'review',
      version: record.version + 1,
      error: null,
      // A text changed by hand stays marked as such, so that an edit here will not overwrite it
      ...(!changedByHand(record, before) && { postSavedAt: post.updatedAt }),
    },
    depth: 0,
  })
}

export function changedByHand(record: WriterArticle, post: Post): boolean {
  return !!record.postSavedAt && Date.parse(post.updatedAt) > Date.parse(record.postSavedAt)
}

function total(spend: SpendEntry[]): number {
  // Rounded: 0.1 + 0.2 would show as 0.30000000000000004 in the admin
  return Number(spend.reduce((sum, item) => sum + item.costUsd, 0).toFixed(4))
}

export function readState(record: WriterArticle): ArticleState {
  const { topic, facts, english, spanish } = record as unknown as ArticleState
  return { topic, facts, english, spanish }
}
