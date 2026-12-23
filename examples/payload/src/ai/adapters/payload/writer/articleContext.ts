import { convertLexicalToMarkdown, editorConfigFactory } from '@payloadcms/richtext-lexical'
import type { SerializedEditorState } from '@payloadcms/richtext-lexical/lexical'
import type { Payload } from 'payload'
import type { BlogPost, Brief, Fact, SitePage } from 'agent-site-blog-writer'
import { collectBlog } from './collectBlog'
import { companyProfile } from './company'
import { writerSettings } from './settings'

/** Pages an article may link to: the ones that sell or explain the work, and published posts */
export function sitePages(posts: BlogPost[]): SitePage[] {
  return [
    // The pages that sell or explain the work: replace with yours
    { path: '/automation', title: 'AI and workflow automation' },
    { path: '/booking', title: 'Online booking and payments' },
    ...posts.filter((post) => post.published).map(({ path, title }) => ({ path, title })),
  ]
}

/** The same pages with their Spanish addresses; a post without a Spanish version gets none */
export async function spanishPages(payload: Payload, posts: BlogPost[]): Promise<SitePage[]> {
  const { docs } = await payload.find({
    collection: 'posts',
    locale: 'all',
    where: { _status: { equals: 'published' } },
    select: { slug: true },
    depth: 0,
    pagination: false,
  })
  const spanish = new Map<string, string | null>(
    docs.map((post) => {
      const slug = post.slug as unknown as { en?: string; es?: string } | null
      return [`/blog/${slug?.en}`, slug?.es ? `/es/blog/${slug.es}` : null]
    }),
  )
  return sitePages(posts).map((page) => ({
    ...page,
    address: page.path.startsWith('/blog/') ? (spanish.get(page.path) ?? null) : `/es${page.path}`,
  }))
}

/**
 * The newest published post of the category in Markdown (or the newest of all): the writer
 * takes its structure and tone, so a change of style in the blog needs no change of prompts.
 */
export async function examplePost(
  payload: Payload,
  category: string,
  locale: 'en' | 'es' = 'en',
): Promise<string> {
  const newest = (inCategory: boolean) =>
    payload.find({
      collection: 'posts',
      locale,
      fallbackLocale: false,
      sort: '-publishedAt',
      limit: 1,
      depth: 0,
      where: {
        _status: { equals: 'published' },
        title: { exists: true }, // it has a version in this language
        ...(inCategory && { 'category.slug': { equals: category } }),
      },
    })
  const post = (await newest(true)).docs[0] ?? (await newest(false)).docs[0]
  if (!post?.content) throw new Error('The blog has no published post to take the format from')

  const body = convertLexicalToMarkdown({
    data: post.content as SerializedEditorState,
    editorConfig: await editorConfigFactory.default({ config: payload.config }),
  })
  return `Title: ${post.title}\nExcerpt: ${post.excerpt}\n\n${body}`
}

/** What an article is about: saved with its draft, so that it can be edited later */
export type ArticleTopic = {
  title: string
  angle: string
  category: string
  ownerAnswer: string
  searchQuery?: string
  insight?: string
}

/** Everything the writer needs: the topic and its facts plus the current state of the blog */
export async function loadBrief(
  payload: Payload,
  topic: ArticleTopic,
  facts: Fact[],
): Promise<Brief> {
  const { posts } = await collectBlog(payload)
  const { audience } = await writerSettings(payload)
  return {
    title: topic.title,
    angle: topic.angle,
    searchQuery: topic.searchQuery,
    insight: topic.insight,
    company: await companyProfile(payload),
    audience,
    now: new Date(),
    ownerAnswer: topic.ownerAnswer,
    facts,
    pages: sitePages(posts),
    example: await examplePost(payload, topic.category),
  }
}
