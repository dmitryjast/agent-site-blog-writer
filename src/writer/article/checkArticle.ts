import type { Fact } from '../facts/collectFacts'
import { linkTargets, unknownLinks, type SitePage } from './links'
import type { Article } from './schema'

export type CheckInput = {
  facts: Fact[]
  ownerAnswer: string
  pages: SitePage[]
  /** The words people search for: the title and the first paragraph must contain them */
  searchQuery?: string
  /** Longest body in words; Spanish needs about a fifth more than English */
  maxWords?: number
}

const LIMITS = {
  title: [20, 70],
  excerpt: [110, 200],
  metaTitle: [20, 62],
  metaDescription: [120, 165],
} as const
const WORDS = [650, 1200] as const
// Most of the query, not all of it: a title reads like a title, not like a search box
const QUERY_COVERAGE = 0.6
const QUERY_STOP_WORDS = new Set(
  'a an and are can do does for how i in is it my of on or the to what when which why with your'.split(
    ' ',
  ),
)
// A statement in every line that leads to the same document looks like spam, not like proof
const MAX_LINKS_PER_SOURCE = 3

// What can be checked without a model. Each problem is a sentence the writer can act on.
export function checkArticle(
  article: Article,
  { facts, ownerAnswer, pages, searchQuery, maxWords = WORDS[1] }: CheckInput,
): string[] {
  const problems: string[] = []
  const { body } = article

  for (const [field, [min, max]] of Object.entries(LIMITS)) {
    const length = article[field as keyof typeof LIMITS].length
    if (length < min || length > max) {
      problems.push(`${field} has ${length} characters, it must have ${min}–${max}.`)
    }
  }

  const words = countWords(body)
  if (words < WORDS[0] || words > maxWords) {
    problems.push(`The body has ${words} words, it must have ${WORDS[0]}–${maxWords}.`)
  }

  if (searchQuery) {
    const opening = body.split(/\n\s*\n/)[0] ?? ''
    for (const [name, text] of [
      ['The title', article.title],
      ['The first paragraph', opening],
    ] as const) {
      if (queryCoverage(searchQuery, text) < QUERY_COVERAGE) {
        problems.push(`${name} does not use the words of the search query "${searchQuery}".`)
      }
    }
  }

  if (/^\s*#/.test(body)) problems.push('Start with a paragraph that answers the question.')
  if ((body.match(/^## /gm) ?? []).length < 3) problems.push('Use at least three ## sections.')
  if (/^#(?!##? )/m.test(body)) problems.push('Use only ## and ### headings.')
  if (/^\s*\|/m.test(body) || /<[a-z]/i.test(body) || /!\[/.test(body)) {
    problems.push('No tables, HTML or images: the blog supports headings, lists, bold and links.')
  }

  for (const target of unknownLinks(body, facts, pages)) {
    problems.push(`The link target "${target}" is neither a fact id nor a page from the list.`)
  }
  if (!linkTargets(body).some((target) => /^f\d+$/.test(target))) {
    problems.push('No source is linked: link the key statements to their facts.')
  }

  const selfTalk = /\b(?:the|our) sources (?:we|only|do(?:es)? not|say)\b/i.exec(body)?.[0]
  if (selfTalk) {
    problems.push(
      `"${selfTalk}" tells the reader how the article was made: say what is open instead.`,
    )
  }

  const urlOf = new Map(facts.map((fact) => [fact.id, fact.url]))
  const perSource = new Map<string, number>()
  for (const target of linkTargets(body)) {
    const url = urlOf.get(target)
    if (url) perSource.set(url, (perSource.get(url) ?? 0) + 1)
  }
  for (const [url, count] of perSource) {
    if (count <= MAX_LINKS_PER_SOURCE) continue
    const ids = facts.filter((fact) => fact.url === url).map((fact) => fact.id)
    problems.push(
      `${count} links lead to one document (facts ${ids.join(', ')}): keep the ${MAX_LINKS_PER_SOURCE} most important, make the others plain text.`,
    )
  }

  const known = new Set(
    numbers(
      [ownerAnswer, ...facts.flatMap((fact) => [fact.claim, fact.quote, fact.context])].join(' '),
    ),
  )
  const invented = new Set(numbers(withoutLinkTargets(body)).filter((item) => !known.has(item)))
  for (const item of invented) {
    problems.push(`The number ${item} is not in the facts or the owner's answer: remove it.`)
  }

  return problems
}

/** Share of the meaningful words of the query found in the text, 0–1; word endings are ignored */
export function queryCoverage(query: string, text: string): number {
  const stems = (value: string) =>
    (value.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [])
      .filter((word) => !QUERY_STOP_WORDS.has(word))
      .map((word) => word.slice(0, 5))
  const wanted = [...new Set(stems(query))]
  if (wanted.length === 0) return 1
  const found = new Set(stems(text))
  return wanted.filter((word) => found.has(word)).length / wanted.length
}

export function countWords(markdown: string): number {
  return withoutLinkTargets(markdown).match(/[\p{L}\p{N}][\p{L}\p{N}'’-]*/gu)?.length ?? 0
}

function withoutLinkTargets(markdown: string): string {
  return markdown.replace(/\]\([^)]*\)/g, ']')
}

/**
 * Numbers above ten: small ones are counting ("three steps"), not facts. Written the same way
 * in both languages, so that 10,000 in an English source matches 10.000 in the Spanish text.
 */
export function numbers(text: string): string[] {
  const found = text.replace(/^\s*\d+\.\s/gm, '').match(/\d+(?:[.,]\d+)*/g) ?? []
  return found
    .filter((item) => /[.,]/.test(item) || Number(item) > 10)
    .map((item) =>
      // Groups of three after the first digits are thousands; anything else is a decimal point
      /^\d{1,3}(?:[.,]\d{3})+$/.test(item) ? item.replace(/[.,]/g, '') : item.replace(',', '.'),
    )
}
