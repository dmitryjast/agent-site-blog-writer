import { generateText, Output, type LanguageModelUsage } from 'ai'
import { z } from 'zod'
import { getModel, type AiConfig } from '../../src/index'
import type { BlogPost, Topic } from '../../src/index'

// The judge reads the notes, the blog and the list, and checks what code cannot: is it new,
// is the insight real, would an owner search for it, is it already on the blog in other words.
// It sees the same notes as the editor, so it judges the choice, not the facts of the news.

const RULES = `You grade a list of article topics suggested for the blog of a company that builds websites, AI assistants and automation. The blog must show business owners that the company knows the newest technology before others do, and rank in Google and AI search.

Grade every topic on six points, each true or false:
- newAbility: it is about something a business can do now with AI or software that it could not do recently, and what it takes. A deadline, a rule explained to everyone, a price change or a retelling of the news is false.
- insight: the insight is something a reader would not find in the first search results (a consequence, a limit, a comparison, a number, a way to set it up), and it follows from the notes. A generic remark is false.
- searchQuery: real words a business owner would type in Google or ask an assistant, matching the title. Jargon only a developer uses, or a query nobody types, is false.
- audience: useful to the audience when deciding whether to invest in AI or automation, and close to what the company builds.
- notBanal: not advice an accountant, lawyer or marketing agency could give, and not a subject on the list the blog does not cover. Being found and measured in AI search (Google AI Overviews and AI Mode, ChatGPT, Perplexity) belongs to this blog: it is what the company's websites are built for. Such a topic is good when it helps the owner decide (is AI search bringing clients, what to change on the site); a tour of a tool's menus is weak.
- notRepeat: no published post or one of its sections already answers it. A new angle on the same subject is fine only when it clearly adds something the post does not cover.

Then grade the list as a whole:
- mix: the topics differ in subject, not only in wording.
- complete: no strong topic from the notes is missing, and the list is not filled with weak ones. An empty list is right when the notes have nothing for this blog.`

const TopicGrade = z.object({
  title: z.string(),
  newAbility: z.boolean(),
  insight: z.boolean(),
  searchQuery: z.boolean(),
  audience: z.boolean(),
  notBanal: z.boolean(),
  notRepeat: z.boolean(),
  problems: z.array(z.string()).describe('One short sentence per false point; empty when none'),
})

const Verdict = z.object({
  topics: z.array(TopicGrade).describe('One per topic, in the order of the list'),
  mix: z.boolean(),
  complete: z.boolean(),
  listProblems: z.array(z.string()).describe('Problems of the list as a whole; empty when none'),
})

export type TopicVerdict = z.infer<typeof TopicGrade>
export type JudgeVerdict = z.infer<typeof Verdict> & { usage: LanguageModelUsage }

export const POINTS = [
  'newAbility',
  'insight',
  'searchQuery',
  'audience',
  'notBanal',
  'notRepeat',
] as const

export function topicPasses(verdict: TopicVerdict): boolean {
  return POINTS.every((point) => verdict[point])
}

export async function judge(
  input: {
    now: string
    audience: string
    avoid: string[]
    company: string
    notes: string
    posts: BlogPost[]
    topics: Topic[]
    expectation?: string
  },
  config: AiConfig,
): Promise<JudgeVerdict> {
  const posts = input.posts
    .map((post) => `- ${post.title} (${post.date}). Sections: ${(post.headings ?? []).join('; ')}`)
    .join('\n')
  const topics = input.topics
    .map(
      (topic, index) =>
        `${index + 1}. ${topic.title}\nAngle: ${topic.angle}\nSearch query: ${topic.searchQuery}\nInsight: ${topic.insight}\nWhy now: ${topic.whyNow}\nSources: ${topic.sourceIds.join(', ')}`,
    )
    .join('\n\n')

  const { output, usage } = await generateText({
    model: getModel(config),
    instructions: RULES,
    prompt: [
      `Today: ${input.now}`,
      `Audience: ${input.audience}`,
      `The company: ${input.company}`,
      `The blog does not cover:\n${input.avoid.map((line) => `- ${line}`).join('\n')}`,
      `Published posts:\n${posts}`,
      `Research notes the editor had:\n<notes>\n${input.notes}\n</notes>`,
      `The list to grade:\n${topics || '(empty)'}`,
      input.expectation && `What this case checks besides the rules: ${input.expectation}`,
    ]
      .filter(Boolean)
      .join('\n\n'),
    output: Output.object({ schema: Verdict }),
    maxRetries: 2,
  })
  return { ...output, usage }
}
