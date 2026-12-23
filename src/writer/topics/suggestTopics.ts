import { generateText, Output, type LanguageModelUsage } from 'ai'
import { getModel, type AiConfig } from '../../providers/model'
import type { Findings } from '../research/findings'
import { addUsage } from '../../providers/usage'
import { checkTopics, type RejectedTopic } from './checkTopics'
import { reviewTopics } from './reviewTopics'
import { TOPICS_INSTRUCTIONS, buildTopicsPrompt } from './prompt'
import { buildTopicsSchema, type Topic } from './schema'

export type BlogPost = {
  title: string
  path: string
  published: boolean
  excerpt: string
  category: string
  date: string
  /** Its ## sections: a subject can be covered inside a post about something else */
  headings?: string[]
}
export type BlogCategory = { slug: string; name: string; description: string }

/** Shown to the owner earlier and not written: nobody can read it, unlike a post */
export type EarlierIdea = { title: string; angle: string }

export type SuggestInput = {
  findings: Findings
  /** What the company does for its clients: topics and questions come from this work */
  company: string
  /** Published posts and drafts: a draft is a topic already taken */
  posts: BlogPost[]
  earlier?: EarlierIdea[]
  categories: BlogCategory[]
  audience: string
  /** Subjects the blog never covers */
  avoid?: string[]
  /** Passed in, not read from the clock: without it a past deadline looks like a coming one */
  now: Date
  /** The owner's own subject: the topics are different articles about it */
  subject?: string
  /** Language of the explanations to the owner; titles stay in English */
  explainIn?: string
}

export type SuggestConfig = AiConfig & {
  reasoning?: 'low' | 'medium' | 'high'
  /** The second look that drops weak topics; on unless turned off (to measure the editor alone) */
  review?: boolean
}

export type SuggestResult = {
  topics: Topic[]
  rejected: RejectedTopic[]
  usage: LanguageModelUsage | null // null: nothing was found, the model was not called
}

export async function suggestTopics(
  input: SuggestInput,
  config: SuggestConfig,
): Promise<SuggestResult> {
  if (input.categories.length === 0) throw new Error('The blog has no categories')
  if (input.findings.sources.length === 0) return { topics: [], rejected: [], usage: null }

  const { output, usage } = await generateText({
    model: getModel(config),
    instructions: TOPICS_INSTRUCTIONS,
    prompt: buildTopicsPrompt({ ...input, explainIn: input.explainIn ?? 'English' }),
    output: Output.object({
      schema: buildTopicsSchema(
        input.categories.map((category) => category.slug),
        input.findings.sources.map((source) => source.id),
      ),
    }),
    reasoning: config.reasoning ?? 'medium',
    maxRetries: 2,
  })

  const checked = checkTopics(
    output.topics,
    input.posts.map((post) => post.title),
    input.earlier?.map((idea) => idea.title),
  )
  if (config.review === false) return { ...checked, usage }
  const reviewed = await reviewTopics(checked.topics, input, config)
  return {
    topics: reviewed.topics,
    rejected: [...checked.rejected, ...reviewed.rejected],
    usage: reviewed.usage ? addUsage([usage, reviewed.usage]) : usage,
  }
}
