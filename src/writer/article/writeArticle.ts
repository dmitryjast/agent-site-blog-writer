import { generateText, Output, type LanguageModelUsage } from 'ai'
import { getModel, type AiConfig } from '../../providers/model'
import { buildBrief, buildRevision, WRITER_INSTRUCTIONS, type Brief } from './prompt'
import { ArticleSchema, type Article } from './schema'

export type WriterConfig = AiConfig & { reasoning?: 'low' | 'medium' | 'high' }

/** Writes the article, or with `revise` rewrites a draft to fix the problems found in it */
export async function writeArticle(
  brief: Brief,
  config: WriterConfig,
  revise?: { article: Article; problems: string[] },
): Promise<{ article: Article; usage: LanguageModelUsage }> {
  const { output, usage } = await generateText({
    model: getModel(config),
    instructions: WRITER_INSTRUCTIONS,
    prompt: revise
      ? `${buildBrief(brief)}\n\n${buildRevision(revise.article, revise.problems)}`
      : buildBrief(brief),
    output: Output.object({ schema: ArticleSchema }),
    reasoning: config.reasoning ?? 'medium',
    maxRetries: 2,
  })
  return { article: output, usage }
}
