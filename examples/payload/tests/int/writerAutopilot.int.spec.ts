// @vitest-environment node
import { getPayload, type Payload } from 'payload'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Article, Topic } from 'agent-site-blog-writer'
import config from '@/payload.config'

// The autopilot: from the schedule to a published post with nobody pressing, on a real database.
// Replaced: the model, the web and Telegram.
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

const HOUR = 3_600_000
/** A cron call some hours from now: the deadlines of the autopilot are counted from the real clock */
const cronIn = (hours: number) => runSchedule(payload, new Date(Date.now() + hours * HOUR))
const autopilot = (data: object = {}) =>
  writer({
    autopilot: true,
    autopilotCover: 'none',
    answerHours: 12,
    publishAfterHours: 12,
    ...data,
  })
const noRemarks = () =>
  vi.mocked(core.produceArticle).mockResolvedValue({
    article: article('English'),
    source: article('English'),
    firstDraft: article('English'),
    findings: [],
    problems: [],
    openProblems: [],
    usage: [USAGE],
  })
const buttons = () =>
  vi
    .mocked(sendToOwner)
    .mock.calls.flatMap(([, rows]) => (rows ?? []).flat().map(({ text }) => text))

describe('Autopilot', () => {
  it('takes the first topic and asks its question, with the time it will wait', async () => {
    await autopilot()
    await runSchedule(payload, MONDAY_10)
    const saved = await record()
    expect(saved).toMatchObject({ status: 'answer', title: 'First topic', autopilot: true })
    expect(saved.answerBy).toBeTruthy()
    expect(messages()).toHaveLength(1)
    expect(messages()[0]).toContain('The autopilot chose this topic')
    expect(messages()[0]).toContain('What did you do for clients?')
  })

  it('writes without an answer when the time is up, and publishes a clean draft later', async () => {
    await autopilot()
    noRemarks()
    await runSchedule(payload, MONDAY_10)
    await cronIn(6)
    expect(core.produceArticle).not.toHaveBeenCalled()

    await cronIn(13)
    expect(vi.mocked(core.produceArticle).mock.calls[0][0].ownerAnswer).toContain(
      'The owner gave no example',
    )
    const saved = await record()
    expect(saved).toMatchObject({ status: 'review', autopilot: true })
    expect(saved.publishAt).toBeTruthy()
    expect(messages().at(-1)).toContain('The autopilot publishes it on')
    expect(buttons()).toContain('✋ Stop the autopilot')
    expect((await posts())[0]._status).toBe('draft')

    // 12 hours from the moment the draft was ready
    await cronIn(11)
    expect((await posts())[0]._status).toBe('draft')
    await cronIn(13)
    expect((await posts())[0]._status).toBe('published')
    expect(await record()).toMatchObject({ status: 'published', autopilot: false, publishAt: null })
    expect(messages().at(-1)).toContain('Published by the autopilot')

    // Published once
    await cronIn(14)
    expect(messages().filter((html) => html.includes('Published by the autopilot'))).toHaveLength(1)
  })

  it('uses the owner’s answer when it comes in time', async () => {
    await autopilot()
    noRemarks()
    await runSchedule(payload, MONDAY_10)
    await write('We gave each role its own access')
    expect(vi.mocked(core.produceArticle).mock.calls[0][0].ownerAnswer).toBe(
      'We gave each role its own access',
    )
    expect((await record()).publishAt).toBeTruthy()
  })

  it('hands a draft with remarks to the owner instead of publishing it', async () => {
    await autopilot()
    await runSchedule(payload, MONDAY_10)
    await cronIn(13)
    expect(messages().at(-2)).toContain('Autopilot did not publish')
    expect(messages().at(-1)).toContain('a long title')
    expect(messages().at(-1)).not.toContain('The autopilot publishes it on')
    expect(await record()).toMatchObject({ status: 'review', autopilot: false, publishAt: null })
    await cronIn(40)
    expect((await posts())[0]._status).toBe('draft')
  })

  it('stops for good when the owner presses Stop', async () => {
    await autopilot()
    noRemarks()
    await runSchedule(payload, MONDAY_10)
    await cronIn(13)
    await press('stop')
    expect(messages().at(-1)).toContain('The autopilot is stopped')
    await cronIn(40)
    expect((await posts())[0]._status).toBe('draft')
    // The ordinary approval still works
    await press('publish')
    expect((await posts())[0]._status).toBe('published')
  })

  it('stops when the owner chooses another way for the topics', async () => {
    await autopilot()
    await runSchedule(payload, MONDAY_10)
    await press('back')
    expect(await record()).toMatchObject({ status: 'topics', autopilot: false })
    await cronIn(13)
    expect(core.produceArticle).not.toHaveBeenCalled()
  })

  it('goes from topics to a published post in one run when both waits are 0', async () => {
    await autopilot({ answerHours: 0, publishAfterHours: 0 })
    noRemarks()
    await runSchedule(payload, MONDAY_10)
    expect((await posts())[0]._status).toBe('published')
    expect(messages()[0]).toContain('The autopilot chose')
    expect(messages().at(-1)).toContain('Published by the autopilot')
  })

  it('adds a pattern cover when a drawn picture is not possible', async () => {
    vi.stubEnv('OPENAI_API_KEY', '')
    await autopilot({ autopilotCover: 'generated' })
    noRemarks()
    await runSchedule(payload, MONDAY_10)
    await cronIn(13)
    const saved = await record()
    expect(saved.cover).toBeTruthy()
    expect(saved.publishAt).toBeTruthy()
    expect((await posts())[0].cover).toBe(saved.cover)
  })

  it('does not publish when it was turned off meanwhile', async () => {
    await autopilot()
    noRemarks()
    await runSchedule(payload, MONDAY_10)
    await cronIn(13)
    await autopilot({ autopilot: false })
    await cronIn(26)
    expect((await posts())[0]._status).toBe('draft')
    expect(messages().at(-2)).toContain('The autopilot was turned off')
    expect(await record()).toMatchObject({ status: 'review', publishAt: null })
  })

  it('leaves /topics and the schedule without it exactly as before', async () => {
    await autopilot()
    await command()
    expect(await record()).toMatchObject({ status: 'topics', autopilot: false })
    expect(messages().at(-1)).toContain('What should the next article be about?')

    await forgetArticles()
    await writer({ autopilot: false })
    await runSchedule(payload, MONDAY_10)
    expect(await record()).toMatchObject({ status: 'topics', autopilot: false })
  })

  it('shows the usual message when the search found nothing worth writing', async () => {
    await autopilot()
    vi.mocked(core.suggestTopics).mockResolvedValue({ topics: [], rejected: [], usage: USAGE })
    await runSchedule(payload, MONDAY_10)
    expect(await record()).toMatchObject({ status: 'topics' })
    expect(messages().at(-1)).toContain('Nothing worth an article')
    expect(buttons()).toContain('🔄 Other topics')
    expect(core.produceArticle).not.toHaveBeenCalled()
  })

  it('takes the best of the topics nobody chose last time, without a new search', async () => {
    await runSchedule(payload, MONDAY_10)
    await autopilot()
    await runSchedule(payload, new Date('2026-12-28T09:05:00Z'))
    expect(core.searchNews).toHaveBeenCalledOnce()
    expect(await record()).toMatchObject({
      status: 'answer',
      title: 'First topic',
      autopilot: true,
    })
  })
})

async function forgetArticles() {
  await payload.delete({ collection: 'writer-articles', where: { id: { exists: true } } })
  vi.mocked(sendToOwner).mockClear()
}
