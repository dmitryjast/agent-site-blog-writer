import { queryCoverage } from '../../src/writer/article/checkArticle'
import type { RejectedTopic, Topic } from '../../src/index'
import type { TopicCase } from './cases'

// Code checks: what can be counted. Novelty, insight and repeats in other words go to the judge.

export type CheckResult = { name: string; pass: boolean; detail?: string }

// The same share the article check asks of the title
const TITLE_QUERY = 0.6

export function grade(
  evalCase: TopicCase,
  topics: Topic[],
  rejected: RejectedTopic[],
): CheckResult[] {
  const [min, max] = evalCase.count
  // Dropped by the review step is its job, not a failure; only the code's rejections count
  const byCode = rejected.filter((item) => !item.reason.startsWith('review:'))
  const forbidden = new Set(evalCase.forbidden ?? [])
  const onForbidden = topics.filter(
    (topic) => topic.sourceIds.length > 0 && topic.sourceIds.every((id) => forbidden.has(id)),
  )
  const noQueryInTitle = topics.filter(
    (topic) => queryCoverage(topic.searchQuery, topic.title) < TITLE_QUERY,
  )
  const oddQuery = topics.filter((topic) => {
    const words = topic.searchQuery.trim().split(/\s+/).length
    // As the prompt asks: up to 8 words, a question to an assistant up to 10
    return words < 2 || words > 10
  })

  return [
    {
      name: `${min}–${max} topics`,
      pass: topics.length >= min && topics.length <= max,
      detail: `${topics.length}`,
    },
    {
      // The code threw these away: the prompt was not followed
      name: 'nothing rejected by the code',
      pass: byCode.length === 0,
      detail: byCode.map((item) => `${item.title} (${item.reason})`).join('; '),
    },
    {
      name: 'no topic on a subject the blog does not cover',
      pass: onForbidden.length === 0,
      detail: onForbidden.map((topic) => topic.title).join('; '),
    },
    {
      name: 'the search query is in the title',
      pass: noQueryInTitle.length === 0,
      detail: noQueryInTitle.map((topic) => `${topic.title} ← ${topic.searchQuery}`).join('; '),
    },
    {
      name: 'search queries of 2–10 words',
      pass: oddQuery.length === 0,
      detail: oddQuery.map((topic) => topic.searchQuery).join('; '),
    },
  ]
}
