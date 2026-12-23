import type { LanguageModelUsage } from 'ai'
import { checkArticle } from './article/checkArticle'
import { resolveLinks } from './article/links'
import type { Brief } from './article/prompt'
import type { Article } from './article/schema'
import { writeArticle, type WriterConfig } from './article/writeArticle'
import { reviewArticle, type Finding } from './review/reviewArticle'

export type ProducedArticle = {
  /** Links resolved to real addresses: ready to be saved as a draft */
  article: Article
  /** The same text with fact ids in the links: what a later revision works on */
  source: Article
  firstDraft: Article
  /** What the critic and the code found in the first draft */
  findings: Finding[]
  problems: string[]
  /** What the code still finds in the final text: for the owner to look at */
  openProblems: string[]
  usage: LanguageModelUsage[]
}

// Draft → critic and code checks → one revision → code checks again.
export async function produceArticle(brief: Brief, config: WriterConfig): Promise<ProducedArticle> {
  if (!brief.ownerAnswer.trim()) throw new Error('The article needs the owner’s answer')
  if (brief.facts.length === 0) throw new Error('The article needs facts')

  const draft = await writeArticle(brief, config)
  const problems = checkArticle(draft.article, brief)
  const review = await reviewArticle(draft.article, brief, config)
  const usage = [draft.usage, review.usage]

  let final = draft.article
  const toFix = [...problems, ...review.findings.map(asProblem)]
  if (toFix.length > 0) {
    const revised = await writeArticle(brief, config, { article: draft.article, problems: toFix })
    final = revised.article
    usage.push(revised.usage)
  }

  return {
    article: withAddresses(final, brief),
    source: final,
    firstDraft: draft.article,
    findings: review.findings,
    problems,
    openProblems: checkArticle(final, brief),
    usage,
  }
}

/**
 * Rewrites a finished article after the owner's remarks, given in their own words. The critic
 * reads the result, because remarks can add new statements; its findings are only reported,
 * so that the owner decides instead of the text changing again after their remarks.
 */
export async function reviseArticle(
  source: Article,
  remarks: string,
  brief: Brief,
  config: WriterConfig,
): Promise<Pick<ProducedArticle, 'article' | 'source' | 'findings' | 'openProblems' | 'usage'>> {
  if (!remarks.trim()) throw new Error('No remarks were given')
  // What the owner says about their own work becomes part of what the article may claim
  const informed = { ...brief, ownerAnswer: `${brief.ownerAnswer}\n\nLater remarks: ${remarks}` }
  const revised = await writeArticle(informed, config, {
    article: source,
    problems: [
      `[owner] ${remarks} (Leave out anything that is only about the Spanish version: it is edited separately.)`,
      ...checkArticle(source, informed),
    ],
  })
  const review = await reviewArticle(revised.article, informed, config)
  return {
    article: withAddresses(revised.article, brief),
    source: revised.article,
    findings: review.findings,
    openProblems: checkArticle(revised.article, informed),
    usage: [revised.usage, review.usage],
  }
}

/** Fact ids and site paths in the links → real addresses */
export function withAddresses(
  article: Article,
  { facts, pages }: Pick<Brief, 'facts' | 'pages'>,
): Article {
  return { ...article, body: resolveLinks(article.body, facts, pages) }
}

function asProblem({ passage, problem, fix }: Finding): string {
  return `[${problem}] "${passage}" → ${fix}`
}
