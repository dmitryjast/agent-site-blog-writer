import { convertMarkdownToLexical, editorConfigFactory } from '@payloadcms/richtext-lexical'
import type { Payload } from 'payload'
import type { Article } from 'agent-site-blog-writer'
import type { Post } from '@/payload-types'

export type DraftInput = {
  /** The draft to overwrite; none = a new post */
  id?: number
  en: Article
  es: Article
  /** Category slug */
  category: string
}

/**
 * Saves both language versions as one unpublished post. Never touches a published post:
 * writing a draft over it could take a live page off the site.
 */
export async function saveDraft(payload: Payload, input: DraftInput): Promise<number> {
  const { id, en, es } = input
  if (id !== undefined) {
    const existing = await payload.findByID({ collection: 'posts', id, depth: 0 })
    if (existing._status === 'published') throw new Error(`Post ${id} is already published`)
  }

  const { docs: categories } = await payload.find({
    collection: 'categories',
    where: { slug: { equals: input.category } },
    limit: 1,
    depth: 0,
  })
  if (!categories[0]) throw new Error(`No category "${input.category}"`)

  const editorConfig = await editorConfigFactory.default({ config: payload.config })
  const fields = (article: Article) => ({
    title: article.title,
    excerpt: article.excerpt,
    metaTitle: article.metaTitle,
    metaDescription: article.metaDescription,
    content: convertMarkdownToLexical({ editorConfig, markdown: article.body }) as Post['content'],
  })
  const english = { ...fields(en), category: categories[0].id, _status: 'draft' as const }

  // Converted before the first write, so that a bad text cannot leave half a post behind
  const spanish = { ...fields(es), _status: 'draft' as const }

  let postId = id
  if (postId === undefined) {
    const author = await agencyAuthor(payload)
    const created = await payload.create({
      collection: 'posts',
      locale: 'en',
      data: { ...english, author, publishedAt: new Date().toISOString() },
      draft: true,
    })
    postId = created.id
  } else {
    await payload.update({ collection: 'posts', id: postId, locale: 'en', data: english })
  }
  await payload.update({ collection: 'posts', id: postId, locale: 'es', data: spanish })
  return postId
}

// The agent writes for the company, so its posts are signed by the company, never by a person.
// No such author: the post has none, and the page shows the company name anyway.
async function agencyAuthor(payload: Payload): Promise<number | undefined> {
  const { docs } = await payload.find({
    collection: 'authors',
    where: { type: { equals: 'organization' } },
    sort: 'createdAt',
    limit: 1,
    depth: 0,
  })
  return docs[0]?.id
}
