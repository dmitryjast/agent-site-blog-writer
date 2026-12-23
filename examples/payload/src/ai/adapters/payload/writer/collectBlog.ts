import type { Payload } from 'payload'
import type { BlogCategory, BlogPost } from 'agent-site-blog-writer'

/** What the blog already has: posts (drafts too, they are topics already taken) and categories */
export async function collectBlog(
  payload: Payload,
): Promise<{ posts: BlogPost[]; categories: BlogCategory[] }> {
  const [posts, categories] = await Promise.all([
    payload.find({ collection: 'posts', locale: 'en', draft: true, depth: 1, pagination: false }),
    payload.find({ collection: 'categories', locale: 'en', depth: 0, pagination: false }),
  ])

  return {
    posts: posts.docs
      .filter((post) => post.title)
      .map((post) => ({
        title: post.title,
        path: `/blog/${post.slug}`,
        published: post._status === 'published',
        excerpt: post.excerpt ?? '',
        category:
          post.category && typeof post.category === 'object' ? post.category.slug : 'no category',
        date: post.publishedAt?.slice(0, 10) ?? 'no date',
        headings: headings(post.content),
      })),
    categories: categories.docs.map((category) => ({
      slug: category.slug,
      name: category.name,
      description: category.description ?? '',
    })),
  }
}

type Node = { type?: string; tag?: string; text?: string; children?: Node[] }

/** The ## headings of a post: what it covers besides its title */
export function headings(content: unknown): string[] {
  const root = (content as { root?: Node } | null)?.root
  return (root?.children ?? [])
    .filter((node) => node.type === 'heading' && node.tag === 'h2')
    .map((node) => text(node).trim())
    .filter(Boolean)
}

function text(node: Node): string {
  return (node.text ?? '') + (node.children ?? []).map(text).join('')
}
