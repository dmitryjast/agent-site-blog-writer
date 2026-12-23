import { generateText, Output, type LanguageModelUsage } from 'ai'
import { z } from 'zod'
import { getModel, type AiConfig } from '../../providers/model'

// Searches for a subject the owner chose. Planned in a call of its own that sees nothing but
// the subject: with the blog's directions and the list of companies in view the model spent
// most of its searches on them, whatever the prompt said.

/** One question about the subject from each side, so that the searches do not repeat */
export const QUERY_SIDES = {
  offer: 'what can be bought or rented today, and at what price',
  use: 'which small businesses already use it, and with what result',
  problems: 'what goes wrong, what it cannot do, criticism',
  data: 'official statistics or a study',
  integration: 'how it connects to a website, booking, orders or a CRM',
  next: 'what has been announced for the next year',
} as const

type Side = keyof typeof QUERY_SIDES
export type PlannedQuery = { side: Side; query: string }

const SIDES = Object.keys(QUERY_SIDES) as [Side, ...Side[]]

const PlanSchema = z.object({
  queries: z.array(z.object({ side: z.enum(SIDES), query: z.string() })),
})

const INSTRUCTIONS = `You plan web searches for an article. For the given subject write one search query for each side:
${SIDES.map((side) => `- ${side}: ${QUERY_SIDES[side]}`).join('\n')}

- Every query names the subject itself or a concrete kind of it; a query that would make sense without the subject is wrong.
- Use the words the sellers and users of the thing use. If the subject is broad, choose the kinds that fit the readers' businesses, and different kinds in different queries.
- 4 to 9 words in English, without quotes or operators. Add the year when prices or news are wanted.`

export async function planQueries(
  input: { subject: string; audience: string; now: Date },
  config: AiConfig,
): Promise<{ queries: PlannedQuery[]; usage: LanguageModelUsage }> {
  const { output, usage } = await generateText({
    model: getModel(config),
    instructions: INSTRUCTIONS,
    prompt: `Subject: ${input.subject}\nReaders: ${input.audience}\nYear: ${input.now.getUTCFullYear()}`,
    output: Output.object({ schema: PlanSchema }),
    maxRetries: 2,
  })
  const queries = onePerSide(output.queries)
  if (queries.length === 0) throw new Error('No searches were planned for the subject')
  return { queries, usage }
}

/** The first query of each side, in the order of QUERY_SIDES */
export function onePerSide(queries: PlannedQuery[]): PlannedQuery[] {
  return SIDES.flatMap((side) => {
    const found = queries.find((item) => item.side === side && item.query.trim())
    return found ? [{ side, query: found.query.trim() }] : []
  })
}
