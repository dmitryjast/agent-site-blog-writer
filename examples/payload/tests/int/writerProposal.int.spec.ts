// @vitest-environment node
import { getPayload, type Payload } from 'payload'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Article, Topic } from 'agent-site-blog-writer'
import config from '@/payload.config'

// From the schedule to a draft that waits for approval, on a real database. Replaced: the
// model, the web and Telegram.
vi.mock('agent-site-blog-writer', async (importOriginal) => ({
  ...(await importOriginal<typeof import('agent-site-blog-writer')>()),
  planQueries: vi.fn(),
  searchNews: vi.fn(),
  suggestTopics: vi.fn(),
  findOriginals: vi.fn(),
  readPage: vi.fn(),
  collectFacts: vi.fn(),
  produceArticle: vi.fn(),
  translateArticle: vi.fn(),
}))
vi.mock('@/lib/telegram', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/telegram')>()),
  sendToOwner: vi.fn(async () => true),
  callTelegram: vi.fn(async () => true),
}))
vi.mock('@/hooks/revalidateSite', () => ({ revalidateSite: vi.fn() }))

const core = await import('agent-site-blog-writer')
const { callTelegram, sendToOwner } = await import('@/lib/telegram')
const { handleOwnerEvent } = await import('@/ai/adapters/payload/writer/handleOwnerEvent')
const { runSchedule } = await import('@/ai/adapters/payload/writer/runSchedule')
const { monthArticleSpendUsd } = await import('@/ai/adapters/payload/budget')

const SITE = 'https://example.com'
const MONDAY_10 = new Date('2026-12-21T09:05:00Z')
const USAGE = { inputTokens: 1000, outputTokens: 1000 } as never
const article = (title: string): Article => ({
  title,
  excerpt: `About ${title}`,
  metaTitle: title,
  metaDescription: `About ${title}`,
  body: `**Answer.**\n\n## Why?\n\n- [Source](f1)`,
})
const topic = (title: string): Topic => ({
  title,
  angle: 'The angle',
  whyNow: 'A new rule',
  searchQuery: 'ai agent permissions',
  insight: 'Most guides forget the roles of the CRM itself',
  readerValue: 'Decide',
  category: 'writer-test',
  sourceIds: ['s1'],
  differsFromBlog: 'New',
  ownerQuestion: 'What did you do for clients?',
  factsToCheck: ['The date'],
})
const fact = (id: string) => ({
  id,
  claim: 'C',
  quote: 'Q',
  context: 'X',
  url: 'https://agency.example/',
  source: 'Agency',
  kind: 'official' as const,
})

let payload: Payload
let agency: { id: number }

const writer = (data: object) =>
  payload.updateGlobal({
    slug: 'settings',
    data: {
      ai: {
        monthlyBudgetUsd: 5,
        writer: {
          enabled: true,
          days: ['mon'],
          everyWeeks: 1,
          hour: 10,
          monthlyLimitUsd: 3,
          autopilot: false,
          ...data,
        },
      },
    },
  })
const records = async () =>
  (
    await payload.find({
      collection: 'writer-articles',
      depth: 0,
      pagination: false,
      sort: 'createdAt',
    })
  ).docs
const record = async () => (await records())[0]
const press = async (action: string) => {
  const { id, version } = await record()
  return handleOwnerEvent(
    payload,
    {
      kind: 'button',
      data: `w:${action.replace(/(\d?)$/, '')}:${id}:${version}${/\d$/.test(action) ? `:${action.at(-1)}` : ''}`,
      callbackId: 'c',
    },
    SITE,
  )
}
const write = (text: string) => handleOwnerEvent(payload, { kind: 'text', text }, SITE)
const command = () => handleOwnerEvent(payload, { kind: 'command', name: 'topics' }, SITE)
const messages = () => vi.mocked(sendToOwner).mock.calls.map(([html]) => html)
const posts = async () =>
  (
    await payload.find({
      collection: 'posts',
      draft: true,
      depth: 0,
      where: { title: { not_equals: 'Example' } },
    })
  ).docs

async function clean() {
  await payload.delete({ collection: 'writer-articles', where: { id: { exists: true } } })
  await payload.delete({ collection: 'posts', where: { id: { exists: true } } })
  await payload.delete({ collection: 'categories', where: { slug: { equals: 'writer-test' } } })
  await payload.delete({ collection: 'authors', where: { name: { like: 'Writer Test' } } })
}

beforeAll(async () => {
  vi.stubEnv('ANTHROPIC_API_KEY', 'test')
  payload = await getPayload({ config: await config })
})
afterAll(async () => {
  await clean()
  await writer({ enabled: false })
})

beforeEach(async () => {
  await clean()
  await writer({})
  await payload.create({ collection: 'categories', data: { name: 'Test', slug: 'writer-test' } })
  const person = await payload.create({
    collection: 'authors',
    data: { type: 'person', name: 'Writer Test Person' },
  })
  agency = await payload.create({
    collection: 'authors',
    data: { type: 'organization', name: 'Writer Test Agency' },
  })
  const example = await payload.create({
    collection: 'posts',
    data: {
      title: 'Example',
      excerpt: 'Example',
      publishedAt: '2026-01-01T00:00:00.000Z',
      _status: 'published',
      author: person.id,
      content: {
        root: { type: 'root', children: [], direction: null, format: '', indent: 0, version: 1 },
      },
    },
  })
  await payload.update({
    collection: 'posts',
    id: example.id,
    locale: 'es',
    data: { title: 'Ejemplo', excerpt: 'Ejemplo', content: example.content },
  })

  vi.clearAllMocks()
  const source = {
    id: 's1',
    url: 'https://news.example/',
    title: 'News',
    age: null,
    kind: 'other' as const,
  }
  vi.mocked(core.planQueries).mockResolvedValue({
    queries: [{ side: 'offer', query: 'q' }],
    usage: USAGE,
  })
  vi.mocked(core.searchNews).mockResolvedValue({
    notes: 'N',
    sources: [source],
    queries: ['a', 'b'],
    problems: [],
    usage: USAGE,
  })
  vi.mocked(core.suggestTopics).mockResolvedValue({
    topics: [topic('First topic'), topic('Second subject')],
    rejected: [],
    usage: USAGE,
  })
  vi.mocked(core.findOriginals).mockResolvedValue({ sources: [], queries: ['c'], usage: USAGE })
  vi.mocked(core.readPage).mockResolvedValue({
    url: 'https://news.example/',
    title: 'News',
    text: 'T',
    truncated: false,
  })
  vi.mocked(core.collectFacts).mockResolvedValue({
    facts: ['f1', 'f2', 'f3', 'f4'].map(fact),
    rejected: [],
    usage: [USAGE],
  })
  vi.mocked(core.produceArticle).mockResolvedValue({
    article: article('English'),
    source: article('English'),
    firstDraft: article('English'),
    findings: [],
    problems: [],
    openProblems: ['a long title'],
    usage: [USAGE],
  })
  vi.mocked(core.translateArticle).mockResolvedValue({
    article: article('Español'),
    source: article('Español'),
    openProblems: [],
    usage: [USAGE],
  })
})

describe('Schedule', () => {
  it('sends topics once for each scheduled time, also when cron calls twice at once', async () => {
    await Promise.all([runSchedule(payload, MONDAY_10), runSchedule(payload, MONDAY_10)])
    expect(await runSchedule(payload, new Date('2026-12-21T10:05:00Z'))).toBe('already done')
    expect(core.searchNews).toHaveBeenCalledOnce()
    expect(messages()).toHaveLength(1)
    expect(messages()[0]).toContain('First topic')
    expect(await record()).toMatchObject({ status: 'topics', version: 2 })
  })

  it('does nothing when it is off or not the time', async () => {
    expect(await runSchedule(payload, new Date('2026-12-22T09:05:00Z'))).toBe('not now')
    await writer({ enabled: false })
    expect(await runSchedule(payload, MONDAY_10)).toBe('off')
    expect(core.searchNews).not.toHaveBeenCalled()
  })

  it('reminds of topics nobody chose instead of paying for new ones', async () => {
    await runSchedule(payload, MONDAY_10)
    await runSchedule(payload, new Date('2026-12-28T09:05:00Z'))
    expect(core.searchNews).toHaveBeenCalledOnce()
    expect(messages().at(-1)).toContain('still waiting')
    expect(await runSchedule(payload, new Date('2026-12-28T10:05:00Z'))).toBe('already done')
  })

  it('searches again when the last search failed', async () => {
    vi.mocked(core.searchNews).mockRejectedValueOnce(new Error('overloaded'))
    await runSchedule(payload, MONDAY_10)
    expect(messages().at(-1)).toContain('No topics this time')
    await runSchedule(payload, new Date('2026-12-28T09:05:00Z'))
    expect(messages().at(-1)).toContain('First topic')
  })
})

describe('From a topic to a draft', () => {
  it('asks one question, writes both languages and sends the draft for approval', async () => {
    await command()
    await press('topic1')
    expect(await record()).toMatchObject({ status: 'answer', title: 'Second subject' })
    expect(messages().at(-1)).toContain('What did you do for clients?')

    await write('We gave each role its own access')
    expect(vi.mocked(core.produceArticle).mock.calls[0][0].ownerAnswer).toBe(
      'We gave each role its own access',
    )
    // The search query of the chosen topic reaches the writer and the translator
    expect(vi.mocked(core.produceArticle).mock.calls[0][0].searchQuery).toBe('ai agent permissions')
    expect(vi.mocked(core.translateArticle).mock.calls[0][0].searchQuery).toBe(
      'ai agent permissions',
    )
    expect(vi.mocked(core.translateArticle).mock.calls[0][0].ownerAnswer).toBe(
      'We gave each role its own access',
    )
    const [post, ...others] = await posts()
    expect(others).toHaveLength(0)
    expect(post).toMatchObject({ title: 'English', _status: 'draft' })
    // Signed by the company, not by the person who wrote the last post
    expect(post.author).toBe(agency.id)
    const saved = await record()
    expect(saved).toMatchObject({ status: 'review', post: post.id, title: 'English' })
    expect((saved.spend as { what: string }[]).map(({ what }) => what)).toEqual([
      'topics',
      'topics',
      'sources',
      'facts',
      'article',
      'translation',
    ])
    expect(messages().at(-1)).toContain('The draft is ready')
    expect(messages().at(-1)).toContain('a long title')

    await press('publish')
    expect((await posts())[0]._status).toBe('published')
  })

  it('says so when a message arrives while the article is being written', async () => {
    await command()
    await press('topic0')
    vi.mocked(core.produceArticle).mockImplementationOnce(async () => {
      await write('One more thing')
      throw new Error('stop here')
    })
    await write('We did')
    expect(messages().some((html) => html.includes('was not used'))).toBe(true)
  })

  it('writes and pays once when the answer arrives twice', async () => {
    await command()
    await press('topic0')
    await Promise.all([write('We did'), write('We did')])
    expect(core.produceArticle).toHaveBeenCalledOnce()
    expect(await posts()).toHaveLength(1)
  })

  it('claims no experience when the question is skipped', async () => {
    await command()
    await press('topic0')
    await press('noanswer')
    expect(vi.mocked(core.produceArticle).mock.calls[0][0].ownerAnswer).toContain('Do not claim')
    expect((await record()).status).toBe('review')
  })

  it('goes on after an error without paying again for what is finished', async () => {
    vi.mocked(core.translateArticle).mockRejectedValueOnce(new Error('overloaded'))
    await command()
    await press('topic0')
    await write('We did')
    expect(messages().at(-1)).toContain('The article is not ready')
    expect(await posts()).toHaveLength(0)

    await press('retry')
    expect(core.collectFacts).toHaveBeenCalledOnce()
    expect(core.produceArticle).toHaveBeenCalledOnce()
    expect((await record()).status).toBe('review')
  })

  it('refuses a topic the sources cannot carry, and starts clean with another one', async () => {
    vi.mocked(core.collectFacts).mockResolvedValueOnce({
      facts: [fact('f1')],
      rejected: [],
      usage: [USAGE],
    })
    await command()
    await press('topic0')
    await write('We did')
    expect(messages().at(-1)).toContain('too few')
    expect(core.produceArticle).not.toHaveBeenCalled()

    await press('topic1')
    await write('We did')
    expect(core.collectFacts).toHaveBeenCalledTimes(2)
    expect((await record()).status).toBe('review')
  })

  it('reads the other sources when one cannot be opened', async () => {
    vi.mocked(core.findOriginals).mockResolvedValueOnce({
      sources: [
        { id: 's1', url: 'https://closed.example/', title: 'C', age: null, kind: 'official' },
      ],
      queries: [],
      usage: USAGE,
    })
    vi.mocked(core.readPage).mockRejectedValueOnce(new Error('403'))
    await command()
    await press('topic0')
    await write('We did')
    expect(core.readPage).toHaveBeenCalledTimes(2)
    expect((await record()).status).toBe('review')
  })

  it('tells the owner when a restart cut the work off', async () => {
    await command()
    const { id } = await record()
    await payload.db.pool.query(
      `UPDATE writer_articles SET status = 'writing', updated_at = now() - interval '20 minutes' WHERE id = $1`,
      [id],
    )
    await runSchedule(payload, new Date('2026-12-22T09:05:00Z'))
    expect(messages().at(-1)).toContain('interrupted')
    expect((await record()).status).toBe('topics')
  })
})

describe('Other topics', () => {
  it('searches again, knows what was offered, and switches the old buttons off', async () => {
    await command()
    const before = await record()
    vi.mocked(core.suggestTopics).mockResolvedValueOnce({
      topics: [topic('Third thing')],
      rejected: [],
      usage: USAGE,
    })
    await press('more')
    const { posts: known, earlier } = vi.mocked(core.suggestTopics).mock.calls[1][0]
    expect(known.map(({ title }) => title)).toEqual(['Example'])
    expect(earlier?.map(({ title }) => title)).toEqual(['First topic', 'Second subject'])

    await handleOwnerEvent(
      payload,
      { kind: 'button', data: `w:topic:${before.id}:${before.version}:0`, callbackId: 'c' },
      SITE,
    )
    expect((await record()).status).toBe('topics')
    expect(vi.mocked(callTelegram).mock.calls.at(-1)?.[1].text).toContain('old version')
  })

  it('takes the owner’s own subject', async () => {
    await command()
    await press('own')
    await write('Robots for hotels')
    expect(vi.mocked(core.searchNews).mock.calls[1][0].subject).toBe('Robots for hotels')
    expect(vi.mocked(core.suggestTopics).mock.calls[1][0].earlier).toEqual([])
    expect(await record()).toMatchObject({ status: 'topics', version: 3 })
  })

  it('can be left for another time', async () => {
    await command()
    await press('drop')
    await command()
    expect((await records()).map(({ status }) => status)).toEqual(['dropped', 'topics'])
  })
})

describe('Limits', () => {
  it('stops at the limit for articles, before any paid call', async () => {
    await writer({ monthlyLimitUsd: 0 })
    await runSchedule(payload, MONDAY_10)
    expect(core.searchNews).not.toHaveBeenCalled()
    expect(messages().at(-1)).toContain('limit for articles')
  })

  it('counts searches and every call', async () => {
    await command()
    // Two searches at $0.01, the search by the cheap model, the choice by the writing model
    expect(await monthArticleSpendUsd(payload)).toBeCloseTo(0.0326, 5)
  })

  it('takes the readers and directions from Settings', async () => {
    await writer({ audience: 'Hotels', directions: 'One\n\n Two ', explainIn: 'Spanish' })
    await command()
    expect(vi.mocked(core.searchNews).mock.calls[0][0]).toMatchObject({
      audience: 'Hotels',
      directions: ['One', 'Two'],
    })
    expect(vi.mocked(core.suggestTopics).mock.calls[0][0].explainIn).toBe('Spanish')
  })

  it('keeps out what the blog does not cover, and knows the company from the site', async () => {
    await writer({ avoid: 'Tax\n\nInvoices ' })
    await command()
    expect(vi.mocked(core.searchNews).mock.calls[0][0].avoid).toEqual(['Tax', 'Invoices'])
    const input = vi.mocked(core.suggestTopics).mock.calls[0][0]
    expect(input.avoid).toEqual(['Tax', 'Invoices'])
    expect(input.company).toContain('DemoCompany.')
    expect(messages().at(-1)).toContain('ai agent permissions')
  })
})
