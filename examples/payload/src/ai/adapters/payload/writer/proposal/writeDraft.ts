import type { Payload } from 'payload'
import { DEFAULT_MODEL } from 'agent-site-blog-writer'
import {
  choosePages,
  collectFacts,
  findOriginals,
  produceArticle,
  readPage,
  translateArticle,
  withAddresses,
  type Article,
  type Fact,
  type PageText,
} from 'agent-site-blog-writer'
import type { WriterArticle } from '@/payload-types'
import type { ArticleTopic } from '../articleContext'
import { examplePost, loadBrief, spanishPages } from '../articleContext'
import { addSpend, saveRecord } from '../articleRecord'
import { collectBlog } from '../collectBlog'
import { OwnerError, paidModel } from '../paidModel'
import { saveDraft } from '../saveDraft'
import { writerSettings } from '../settings'
import { WATCHLIST } from '../sources'
import type { SuggestedTopic } from './findTopics'

const MAX_PAGES = 6
// Some sites refuse robots, so more addresses are tried than pages are needed
const MAX_TRIES = 12
/** Below this an article would be opinion with a couple of links */
const MIN_FACTS = 4

/** What the article is about, with what is needed to collect its facts */
export type ChosenTopic = ArticleTopic &
  Pick<SuggestedTopic, 'sources' | 'factsToCheck' | 'ownerQuestion'>

/**
 * Sources → facts → English article → Spanish version → draft post. PAID, several minutes.
 *
 * Every finished part is saved at once: after an error or a restart the work goes on from
 * there, and nothing is paid for twice.
 */
export async function writeDraft(
  payload: Payload,
  record: WriterArticle,
): Promise<{ record: WriterArticle; notes: string[] }> {
  const topic = record.topic as unknown as ChosenTopic
  const save = (data: Partial<WriterArticle>) =>
    payload.update({ collection: 'writer-articles', id: record.id, data, depth: 0 })

  let facts = record.facts as unknown as Fact[] | null
  if (!facts?.length) {
    facts = await gatherFacts(payload, record.id, topic)
    await save({ facts: facts as never })
  }

  const { model } = await writerSettings(payload)
  const { posts } = await collectBlog(payload)
  const brief = await loadBrief(payload, topic, facts)
  const notes: string[] = []

  let english = record.english as unknown as Article | null
  if (!english) {
    const written = await produceArticle(brief, await paidModel(payload, model))
    await addSpend(payload, record.id, 'article', written.usage, model)
    english = written.source
    notes.push(...written.openProblems)
    await save({ english: english as never })
  }

  const pages = await spanishPages(payload, posts)
  let spanish = record.spanish as unknown as Article | null
  if (!spanish) {
    const translated = await translateArticle(
      {
        source: english,
        facts,
        pages,
        ownerAnswer: topic.ownerAnswer,
        searchQuery: topic.searchQuery,
        example: await examplePost(payload, topic.category, 'es'),
      },
      await paidModel(payload, model),
    )
    await addSpend(payload, record.id, 'translation', translated.usage, model)
    spanish = translated.source
    notes.push(...translated.openProblems.map((problem) => `Spanish: ${problem}`))
    await save({ spanish: spanish as never })
  }

  const post = record.post && typeof record.post === 'object' ? record.post.id : record.post
  const postId = await saveDraft(payload, {
    id: post ?? undefined,
    en: withAddresses(english, brief),
    es: withAddresses(spanish, { facts, pages }),
    category: topic.category,
  })
  const saved = await saveRecord(
    payload,
    postId,
    { topic, facts, english, spanish },
    { id: record.id },
  )
  return { record: saved, notes }
}

async function gatherFacts(payload: Payload, id: number, topic: ChosenTopic): Promise<Fact[]> {
  const config = await paidModel(payload, DEFAULT_MODEL)
  const { audience } = await writerSettings(payload)
  const originals = await findOriginals(
    { ...topic, audience, watchlist: WATCHLIST, now: new Date() },
    config,
  )
  await addSpend(payload, id, 'sources', [originals.usage], config.model, originals.queries.length)

  const pages: PageText[] = []
  for (const url of choosePages(originals.sources, topic.sources, MAX_TRIES)) {
    if (pages.length === MAX_PAGES) break
    // Many sites refuse robots: the article is written from the pages that can be read
    await readPage(url).then(
      (page) => pages.push(page),
      (error) => payload.logger.warn(`Source not read: ${url}: ${error?.message ?? error}`),
    )
  }
  if (pages.length === 0) throw new OwnerError('None of the sources could be opened.')

  const { facts, usage } = await collectFacts({ ...topic, pages, watchlist: WATCHLIST }, config)
  await addSpend(payload, id, 'facts', usage, config.model)
  if (facts.length < MIN_FACTS) {
    throw new OwnerError(
      `Only ${facts.length} statements could be proven by the sources, too few for a solid article. Better choose another topic.`,
    )
  }
  return facts
}
