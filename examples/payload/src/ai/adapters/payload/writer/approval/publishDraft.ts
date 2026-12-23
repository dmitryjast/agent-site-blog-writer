import type { Payload } from 'payload'
import type { Post } from '@/payload-types'

/** Puts the post on the site, dated today, and returns its address in each language */
export async function publishDraft(
  payload: Payload,
  postId: number,
  site: string,
): Promise<{ en: string; es: string }> {
  await payload.update({
    collection: 'posts',
    id: postId,
    data: { _status: 'published', publishedAt: new Date().toISOString() },
    depth: 0,
  })
  return postAddresses(payload, postId, site)
}

export async function postAddresses(payload: Payload, postId: number, site: string) {
  const post = await payload.findByID({ collection: 'posts', id: postId, locale: 'all', depth: 0 })
  const slug = post.slug as unknown as Record<'en' | 'es', string>
  return { en: `${site}/blog/${slug.en}`, es: `${site}/es/blog/${slug.es}` }
}

/** null = the post was deleted */
export function findPost(payload: Payload, postId: number): Promise<Post | null> {
  return payload.findByID({
    collection: 'posts',
    id: postId,
    draft: true,
    depth: 0,
    disableErrors: true,
  })
}
