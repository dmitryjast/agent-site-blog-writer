import { z } from 'zod'

// The fields of a blog post. The lengths are checked by code (checkArticle.ts): models count
// characters badly, so here they are only a hint.
export const ArticleSchema = z.object({
  title: z.string().describe('Plain and concrete, up to 70 characters'),
  excerpt: z.string().describe('What the reader gets, 1–2 sentences, 120–200 characters'),
  metaTitle: z.string().describe('For search results, up to 60 characters'),
  metaDescription: z.string().describe('For search results, 120–165 characters'),
  body: z.string().describe('The article in Markdown, without the title'),
})

export type Article = z.infer<typeof ArticleSchema>
