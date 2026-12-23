import type { Payload } from 'payload'
import { reviseArticle, translateArticle } from 'agent-site-blog-writer'
import type { WriterArticle } from '@/payload-types'
import { examplePost, loadBrief, spanishPages } from '../articleContext'
import { collectBlog } from '../collectBlog'
import { saveDraft } from '../saveDraft'
import { writerSettings } from '../settings'
import { addSpend, readState, saveRecord } from '../articleRecord'
import { asNote } from './messages'
import { paidModel } from '../paidModel'

/** Edits both languages the way the owner asked and saves them over the same draft */
export async function reviseDraft(
  payload: Payload,
  record: WriterArticle,
  postId: number,
  remarks: string,
): Promise<{ record: WriterArticle; notes: string[] }> {
  const { model } = await writerSettings(payload)
  const config = await paidModel(payload, model)
  const { topic, facts, english, spanish } = readState(record)
  const brief = await loadBrief(payload, topic, facts)

  const revised = await reviseArticle(english, remarks, brief, config)
  await addSpend(payload, record.id, 'edit', revised.usage, model)

  const { posts } = await collectBlog(payload)
  // From now on the owner's remarks are part of what the article may say about their work
  const ownerAnswer = `${topic.ownerAnswer}\n\nLater remarks: ${remarks}`
  const translated = await translateArticle(
    {
      source: revised.source,
      facts,
      pages: await spanishPages(payload, posts),
      ownerAnswer,
      searchQuery: topic.searchQuery,
      example: await examplePost(payload, topic.category, 'es'),
      previous: { english, spanish, remarks },
    },
    config,
  )
  await addSpend(payload, record.id, 'translation', translated.usage, model)

  await saveDraft(payload, {
    id: postId,
    en: revised.article,
    es: translated.article,
    category: topic.category,
  })
  const saved = await saveRecord(
    payload,
    postId,
    {
      topic: { ...topic, ownerAnswer },
      facts,
      english: revised.source,
      spanish: translated.source,
    },
    { remarks },
  )
  const notes = [
    ...revised.openProblems,
    ...translated.openProblems.map((problem) => `Spanish: ${problem}`),
    ...revised.findings.map(asNote),
  ]
  return { record: saved, notes }
}
