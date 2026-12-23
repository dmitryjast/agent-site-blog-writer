import { createAnthropic } from '@ai-sdk/anthropic'
import { generateText, type LanguageModelUsage } from 'ai'
import { addUsage } from '../../providers/usage'
import { RESEARCH_INSTRUCTIONS, buildResearchPrompt, type ResearchPass } from './prompt'
import type { WatchedSource } from './watchlist'
import { collectFindings, type AnswerPart, type Findings, type FoundPage } from './findings'

export type ResearchInput = {
  /** What the blog is about; the search stays inside these */
  directions: string[]
  /** Who reads the blog, in one sentence */
  audience: string
  /** Subjects the blog never covers */
  avoid?: string[]
  /** Companies, regulators and authors to follow */
  watchlist?: WatchedSource[]
  /** The owner's own subject: all searches go into it instead of the directions */
  subject?: string
  /** Searches to run for the subject, from planQueries */
  queries?: string[]
  /** Passed in, not read from the clock: the model does not know the date by itself */
  now: Date
  /** How old a story may be to count as news */
  maxAgeDays?: number
}

// Web search is a tool of the Anthropic API, so this stage needs an Anthropic key and model
export type ResearchConfig = {
  model: string
  apiKey: string
  /** Upper limit of searches per run: each one is billed and adds its results to the input */
  maxSearches?: number
}

export type ResearchResult = Findings & {
  queries: string[]
  /** What went wrong in a search pass: failed searches, notes dropped for lack of sources */
  problems: string[]
  usage: LanguageModelUsage
}

const DEFAULT_MAX_AGE_DAYS = 45
// One subject has fewer fresh stories than a whole field, so the search looks further back
const SUBJECT_MAX_AGE_DAYS = 180
// About one per direction and a couple to trace a claim back to its original source
const DEFAULT_MAX_SEARCHES = 8
// Of them, searches only on the sites the agent follows: their own announcements, not retellings
const WATCHLIST_SEARCHES = 4

// Searches the web and returns short notes whose sources were attached by code. A separate
// call from choosing the topics: the API does not combine citations with a JSON schema.
export async function searchNews(
  input: ResearchInput,
  config: ResearchConfig,
): Promise<ResearchResult> {
  const watchlist = input.watchlist ?? []
  const maxSearches = config.maxSearches ?? DEFAULT_MAX_SEARCHES
  const domains = watchlist.flatMap((source) => source.domains)
  // The owner's subject is one search over everything: the watchlist would pull it away
  const split = !input.subject && domains.length > 0 && maxSearches > WATCHLIST_SEARCHES
  const runs = await Promise.all(
    split
      ? [
          searchOnce(input, config, 'watchlist', WATCHLIST_SEARCHES, domains),
          searchOnce(input, config, 'open', maxSearches - WATCHLIST_SEARCHES),
        ]
      : [searchOnce(input, config, undefined, maxSearches)],
  )

  // Notes without a single attached source are the model's memory, not news: never passed on
  const problems = runs.flatMap((run) => [
    ...run.errors.map((code) => `${run.name}: a search failed (${code})`),
    ...(cited(run.content) ? [] : [`${run.name}: notes without sources were dropped`]),
  ])
  const kept = runs.filter((run) => cited(run.content))
  // One list of sources for both: the same page cited twice keeps one number
  const content = kept.flatMap((run, index) =>
    index === 0 ? run.content : [{ type: 'text', text: '\n\n' }, ...run.content],
  )
  return {
    ...collectFindings(
      content,
      runs.flatMap((run) => run.pages),
      watchlist,
    ),
    queries: runs.flatMap((run) => run.queries),
    problems,
    usage: addUsage(runs.map((run) => run.usage)),
  }
}

async function searchOnce(
  input: ResearchInput,
  config: ResearchConfig,
  pass: ResearchPass | undefined,
  maxUses: number,
  allowedDomains?: string[],
) {
  const watchlist = input.watchlist ?? []
  const anthropic = createAnthropic({ apiKey: config.apiKey })
  const result = await generateText({
    model: anthropic(config.model),
    instructions: RESEARCH_INSTRUCTIONS,
    prompt: buildResearchPrompt({
      ...input,
      pass,
      searches: maxUses,
      watchlist,
      maxAgeDays: input.maxAgeDays ?? (input.subject ? SUBJECT_MAX_AGE_DAYS : DEFAULT_MAX_AGE_DAYS),
    }),
    tools: {
      web_search: anthropic.tools.webSearch_20260318({
        maxUses,
        allowedDomains,
        // Plain searches, without the code-execution filtering of the newer versions
        allowedCallers: ['direct'],
      }),
    },
    maxRetries: 2,
  })

  const pages: FoundPage[] = result.sources.flatMap((source) =>
    source.sourceType === 'url'
      ? [
          {
            url: source.url,
            title: source.title ?? null,
            age: (source.providerMetadata?.anthropic?.pageAge as string | null | undefined) ?? null,
          },
        ]
      : [],
  )
  const queries = result.content.flatMap((part) =>
    part.type === 'tool-call' && part.toolName === 'web_search'
      ? [String((part.input as { query?: unknown }).query ?? '')]
      : [],
  )
  // A failed search comes back as a result with an error code instead of pages
  const errors = result.content.flatMap((part) => {
    const output =
      (part as { output?: unknown; result?: unknown; error?: unknown }).output ??
      (part as { result?: unknown }).result ??
      (part as { error?: unknown }).error
    const code = (output as { errorCode?: string } | undefined)?.errorCode
    return part.type.startsWith('tool-') && code ? [code] : []
  })
  return {
    name: pass ?? 'search',
    content: result.content as AnswerPart[],
    pages,
    queries,
    errors,
    usage: result.usage,
  }
}

function cited(content: AnswerPart[]): boolean {
  return content.some((part) =>
    (part.citations ?? []).some(({ source }) => source.sourceType === 'url' && source.url),
  )
}
