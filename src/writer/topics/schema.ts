import { z } from 'zod'

// Built per run: the category and the sources are picked from lists, so the model cannot
// invent a category the blog does not have or a source nobody found.
export function buildTopicsSchema(categorySlugs: string[], sourceIds: string[]) {
  return z.object({
    topics: z
      .array(
        z.object({
          searchQuery: z
            .string()
            .describe(
              'First, the search query in English that a business owner is starting to type and this article should rank for: 2–8 words',
            ),
          title: z
            .string()
            .describe(
              'Working title in English, specific, under 70 characters, containing the words of searchQuery',
            ),
          angle: z
            .string()
            .describe('The question the article answers and the position it takes, 1–2 sentences'),
          whyNow: z.string().describe('What changed recently that makes it timely, 1 sentence'),
          insight: z
            .string()
            .describe(
              'What the reader learns that the first search results do not tell, 1 sentence',
            ),
          readerValue: z
            .string()
            .describe('What the reader can decide or do after reading, 1 sentence'),
          category: z.enum(categorySlugs as [string, ...string[]]),
          sourceIds: z
            .array(z.enum(sourceIds as [string, ...string[]]))
            .describe('Ids of the sources that support this topic'),
          differsFromBlog: z
            .string()
            .describe(
              'The closest post from existing_posts, by its title, and what this article adds to it, 1 sentence',
            ),
          ownerQuestion: z
            .string()
            .describe('One question about the owner’s work for clients that would make it expert'),
          factsToCheck: z
            .array(z.string())
            .describe(
              'Dates, prices or rules to confirm in the original source before writing: disputed, or known only from a third party. Empty when none',
            ),
        }),
      )
      .describe('Best first, at most 5. Fewer, or none, when the material is weak'),
  })
}

export type Topic = z.infer<ReturnType<typeof buildTopicsSchema>>['topics'][number]
