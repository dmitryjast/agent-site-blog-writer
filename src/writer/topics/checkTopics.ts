import { queryCoverage } from '../article/checkArticle'
import type { Topic } from './schema'

export type RejectedTopic = { title: string; reason: string }

const MAX_TOPICS = 5
// Share of common words from which two titles count as the same topic. Catches re-worded
// titles only; the same subject under different words is left to the prompt and the owner.
const SAME_TITLE = 0.6
// The article's title will have to contain the query: a topic whose title does not is aimed
// at another search. The same share the article check asks for.
const TITLE_QUERY = 0.6

// What the prompt asks for, enforced: a source for every topic, no repeats, at most five.
// Rejected topics are returned too, so that a weak run is visible instead of just short.
export function checkTopics(
  topics: Topic[],
  existingTitles: string[],
  earlierTitles: string[] = [],
): { topics: Topic[]; rejected: RejectedTopic[] } {
  const kept: Topic[] = []
  const rejected: RejectedTopic[] = []

  for (const topic of topics) {
    const repeats = existingTitles.find((title) => titleOverlap(title, topic.title) >= SAME_TITLE)
    const again = earlierTitles.find((title) => titleOverlap(title, topic.title) >= SAME_TITLE)
    const twin = kept.find((other) => titleOverlap(other.title, topic.title) >= SAME_TITLE)
    const reason =
      topic.sourceIds.length === 0
        ? 'no source'
        : words(topic.searchQuery) < 2
          ? 'no search query'
          : words(topic.insight) < 6
            ? 'no insight'
            : queryCoverage(topic.searchQuery, topic.title) < TITLE_QUERY
              ? 'the title does not use the search query'
              : repeats
                ? `repeats the post "${repeats}"`
                : again
                  ? `was offered before as "${again}"`
                  : twin
                    ? `repeats the topic "${twin.title}"`
                    : kept.length >= MAX_TOPICS
                      ? `over the limit of ${MAX_TOPICS}`
                      : null
    if (reason) rejected.push({ title: topic.title, reason })
    else kept.push({ ...topic, sourceIds: [...new Set(topic.sourceIds)] })
  }

  return { topics: kept, rejected }
}

function words(text: string): number {
  return text.trim().split(/\s+/).filter(Boolean).length
}

/** Common words divided by the words of the shorter title, 0–1 */
export function titleOverlap(a: string, b: string): number {
  const first = titleWords(a)
  const second = titleWords(b)
  const shorter = Math.min(first.size, second.size)
  if (shorter === 0) return 0
  return [...first].filter((word) => second.has(word)).length / shorter
}

// Words of the audience and the field are in almost every title of this blog: two titles
// that share only them ("AI agent for small business") are different topics
const STOP_WORDS = new Set(
  'a an and are as at by can do does for from how in is it its of on or should that the their this to what when which who why with without you your ai small business businesses'.split(
    ' ',
  ),
)

function titleWords(title: string): Set<string> {
  const words = title.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []
  return new Set(words.filter((word) => !STOP_WORDS.has(word)))
}
