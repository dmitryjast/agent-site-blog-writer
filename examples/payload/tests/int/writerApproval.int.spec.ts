// @vitest-environment node
import { existsSync } from 'node:fs'
import path from 'node:path'
import { getPayload, type Payload } from 'payload'
import sharp from 'sharp'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import config from '@/payload.config'
import type { Article } from 'agent-site-blog-writer'

// The whole approval in Telegram on a real database. Replaced: the model (no paid calls)
// and Telegram itself.
vi.mock('agent-site-blog-writer', async (importOriginal) => ({
  ...(await importOriginal<typeof import('agent-site-blog-writer')>()),
  reviseArticle: vi.fn(),
  translateArticle: vi.fn(),
  describePhoto: vi.fn(),
  suggestPicture: vi.fn(),
  generatePicture: vi.fn(),
}))
vi.mock('@/lib/telegram', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/telegram')>()),
  sendToOwner: vi.fn(async () => true),
  callTelegram: vi.fn(async () => true),
  downloadTelegramFile: vi.fn(),
}))
vi.mock('@/hooks/revalidateSite', () => ({ revalidateSite: vi.fn() }))

const { describePhoto, generatePicture, reviseArticle, suggestPicture, translateArticle } =
  await import('agent-site-blog-writer')
const { callTelegram, downloadTelegramFile, sendToOwner } = await import('@/lib/telegram')
const { saveRecord } = await import('@/ai/adapters/payload/writer/articleRecord')
const { handleOwnerEvent } = await import('@/ai/adapters/payload/writer/handleOwnerEvent')
const { saveDraft } = await import('@/ai/adapters/payload/writer/saveDraft')
const { monthSpendUsd } = await import('@/ai/adapters/payload/budget')

const SITE = 'https://example.com'
const MODEL_CALL = { inputTokens: 1000, outputTokens: 1000 } as never
const article = (title: string): Article => ({
  title,
  excerpt: `About ${title}`,
  metaTitle: title,
  metaDescription: `About ${title}`,
  body: `**Answer.**\n\n## Why?\n\n- [Source](f1)`,
})

let payload: Payload
let postId: number
let recordId: number

const press = (action: string, version = 1) =>
  handleOwnerEvent(
    payload,
    { kind: 'button', data: `w:${action}:${recordId}:${version}`, callbackId: 'c', messageId: 7 },
    SITE,
  )
const sendPhoto = () => handleOwnerEvent(payload, { kind: 'photo', fileId: 'f' }, SITE)
const write = (text: string) => handleOwnerEvent(payload, { kind: 'text', text }, SITE)
const record = () => payload.findByID({ collection: 'writer-articles', id: recordId, depth: 0 })
const post = () => payload.findByID({ collection: 'posts', id: postId, draft: true, depth: 0 })
const messages = () => vi.mocked(sendToOwner).mock.calls.map(([html]) => html)
const answers = () =>
  vi
    .mocked(callTelegram)
    .mock.calls.filter(([method]) => method === 'answerCallbackQuery')
    .map(([, params]) => params.text)

async function clean() {
  await payload.delete({ collection: 'writer-articles', where: { id: { exists: true } } })
  await payload.delete({ collection: 'posts', where: { id: { exists: true } } })
  await payload.delete({ collection: 'media', where: { filename: { contains: 'cover-' } } })
  await payload.delete({ collection: 'categories', where: { slug: { equals: 'writer-test' } } })
}

beforeAll(async () => {
  vi.stubEnv('ANTHROPIC_API_KEY', 'test')
  payload = await getPayload({ config: await config })
  await payload.updateGlobal({ slug: 'settings', data: { ai: { monthlyBudgetUsd: 5 } } })
})

afterAll(clean)

beforeEach(async () => {
  await clean()
  await payload.create({
    collection: 'categories',
    data: { name: 'Test', slug: 'writer-test' },
  })
  // A published post in both languages: the example of format
  const example = await payload.create({
    collection: 'posts',
    data: {
      title: 'Example',
      excerpt: 'Example',
      publishedAt: '2026-01-01T00:00:00.000Z',
      _status: 'published',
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
  const [english, spanish] = [article('First title'), article('Primer título')]
  postId = await saveDraft(payload, { en: english, es: spanish, category: 'writer-test' })
  const topic = { title: 'T', angle: 'A', category: 'writer-test', ownerAnswer: 'We do it.' }
  const saved = await saveRecord(payload, postId, { topic, facts: [], english, spanish })
  recordId = saved.id

  vi.mocked(sendToOwner).mockClear()
  vi.mocked(callTelegram).mockClear()
  vi.mocked(reviseArticle)
    .mockReset()
    .mockResolvedValue({
      article: article('Second title'),
      source: article('Second title'),
      findings: [{ passage: 'Some words', problem: 'unclear', fix: 'Explain them' }],
      openProblems: [],
      usage: [MODEL_CALL],
    })
  vi.mocked(translateArticle)
    .mockReset()
    .mockResolvedValue({
      article: article('Segundo título'),
      source: article('Segundo título'),
      openProblems: [],
      usage: [MODEL_CALL],
    })
})

describe('Publish', () => {
  it('puts the post on the site in both languages and sends the addresses', async () => {
    expect((await post())._status).toBe('draft')
    await press('publish')

    expect((await post())._status).toBe('published')
    expect((await record()).status).toBe('published')
    expect(messages().join()).toContain(`${SITE}/blog/first-title`)
    expect(messages().join()).toContain(`${SITE}/es/blog/primer-titulo`)
  })

  it('happens once, however many times the press arrives', async () => {
    await Promise.all([press('publish'), press('publish'), press('publish')])
    expect(messages()).toHaveLength(1)
  })
})

describe('Edit', () => {
  it('asks for the changes, edits both languages and sends the new version', async () => {
    await press('edit')
    expect((await record()).status).toBe('editing')
    await write('Make it shorter')

    const saved = await record()
    expect(saved).toMatchObject({ status: 'review', version: 2, title: 'Second title' })
    expect(saved.remarks).toBe('Make it shorter')
    expect((saved.topic as { ownerAnswer: string }).ownerAnswer).toContain('Make it shorter')
    expect((await post()).title).toBe('Second title')
    expect((await post())._status).toBe('draft')
    // The translator gets the earlier Spanish text, so that it is not written from scratch
    expect(vi.mocked(translateArticle).mock.calls[0][0].previous).toMatchObject({
      spanish: { title: 'Primer título' },
      remarks: 'Make it shorter',
    })
    expect(messages().at(-1)).toContain('version 2')
    expect(messages().at(-1)).toContain('Explain them')
  })

  it('switches off the buttons of the earlier version', async () => {
    await press('edit')
    await write('Make it shorter')
    await press('publish', 1)
    expect((await post())._status).toBe('draft')
    expect(answers().at(-1)).toContain('old version')

    await press('publish', 2)
    expect((await post())._status).toBe('published')
  })

  it('pays once when the same text arrives twice', async () => {
    await press('edit')
    await Promise.all([write('Make it shorter'), write('Make it shorter')])
    expect(reviseArticle).toHaveBeenCalledOnce()
  })

  it('counts every paid step in the monthly budget, also when a later step fails', async () => {
    const before = await monthSpendUsd(payload)
    vi.mocked(translateArticle).mockRejectedValueOnce(new Error('overloaded'))
    await press('edit')
    await write('Make it shorter')

    expect(await monthSpendUsd(payload)).toBeGreaterThan(before)
    expect((await post()).title).toBe('First title')
    expect(await record()).toMatchObject({ status: 'review', version: 1 })
    expect(messages().join()).toContain('The article was not edited')
    // The buttons still work
    await press('publish')
    expect((await post())._status).toBe('published')
  })

  it('does not overwrite a draft changed by hand in the admin', async () => {
    await payload.update({ collection: 'posts', id: postId, data: { title: 'By hand' } })
    await press('edit')
    await write('Make it shorter')
    expect(reviseArticle).not.toHaveBeenCalled()
    expect((await post()).title).toBe('By hand')
  })

  it('stops at the monthly budget', async () => {
    await payload.updateGlobal({ slug: 'settings', data: { ai: { monthlyBudgetUsd: 0 } } })
    await press('edit')
    await write('Make it shorter')
    expect(reviseArticle).not.toHaveBeenCalled()
    expect(messages().join()).toContain('budget')
    await payload.updateGlobal({ slug: 'settings', data: { ai: { monthlyBudgetUsd: 5 } } })
  })

  it('can be cancelled; a text without "Edit" costs nothing', async () => {
    await press('edit')
    await press('cancel')
    await write('Make it shorter')
    expect((await record()).status).toBe('review')
    expect(reviseArticle).not.toHaveBeenCalled()
  })
})

describe('Cover', () => {
  const media = async (locale: 'en' | 'es' = 'en') => {
    const { docs } = await payload.find({
      collection: 'media',
      locale,
      where: { filename: { contains: 'cover-' } },
      depth: 0,
    })
    return docs
  }
  const onDisk = (name: string) => existsSync(path.resolve(process.cwd(), 'media', name))

  beforeEach(async () => {
    const photo = await sharp({
      create: { width: 1280, height: 960, channels: 3, background: '#888888' },
    })
      .jpeg()
      .toBuffer()
    vi.mocked(downloadTelegramFile).mockReset().mockResolvedValue(photo)
    vi.mocked(describePhoto)
      .mockReset()
      .mockResolvedValue({ alt: { en: 'A desk', es: 'Una mesa' }, usage: MODEL_CALL })
  })

  it('offers a photo, a drawn picture and no cover', async () => {
    await press('cover')
    const buttons = vi.mocked(sendToOwner).mock.calls.at(-1)?.[1]?.flat() ?? []
    expect(buttons.map(({ data }) => data.split(':')[1])).toEqual([
      'photo',
      'generate',
      'prompt',
      'pattern',
      'nocover',
    ])
    expect(await record()).toMatchObject({ status: 'review', version: 1 })
  })

  it('puts the owner’s photo on the draft, described in both languages', async () => {
    await press('photo')
    expect((await record()).status).toBe('photo')
    await sendPhoto()

    const [file] = await media()
    expect(file).toMatchObject({ alt: 'A desk', width: 1280, height: 853, mimeType: 'image/jpeg' })
    expect((await media('es'))[0].alt).toBe('Una mesa')
    expect(await post()).toMatchObject({ cover: file.id, _status: 'draft', title: 'First title' })
    expect(await record()).toMatchObject({ status: 'review', version: 2, cover: file.id })
    expect((await record()).costUsd).toBeGreaterThan(0)
    expect(messages().at(-1)).toContain('With a cover')
  })

  it('writes a prompt for an image generator and takes the picture made with it', async () => {
    vi.mocked(suggestPicture).mockReset().mockResolvedValue({
      prompt: 'A desk <with> keys',
      usage: MODEL_CALL,
    })
    await Promise.all([press('prompt'), press('prompt')])
    expect(suggestPicture).toHaveBeenCalledOnce()
    expect(messages().at(-1)).toContain('<pre>A desk &lt;with&gt; keys</pre>')
    expect(await record()).toMatchObject({ status: 'photo', version: 1 })

    await sendPhoto()
    expect(await media()).toHaveLength(1)
    expect((await record()).status).toBe('review')
  })

  it('draws a picture with an image model from the prompt, paid once', async () => {
    vi.mocked(suggestPicture).mockReset().mockResolvedValue({ prompt: 'A desk', usage: MODEL_CALL })
    vi.mocked(generatePicture)
      .mockReset()
      .mockResolvedValue(
        await sharp({ create: { width: 1536, height: 1024, channels: 3, background: '#2436d8' } })
          .png()
          .toBuffer(),
      )
    const key = process.env.OPENAI_API_KEY
    process.env.OPENAI_API_KEY = 'test'
    try {
      await Promise.all([press('generate'), press('generate')])
    } finally {
      process.env.OPENAI_API_KEY = key
    }
    expect(generatePicture).toHaveBeenCalledOnce()
    expect(vi.mocked(generatePicture).mock.calls[0][0]).toBe('A desk')
    const [file] = await media()
    expect(file).toMatchObject({ alt: 'A desk', width: 1536, height: 1024, mimeType: 'image/jpeg' })
    expect(await record()).toMatchObject({ status: 'review', version: 2, cover: file.id })
    // The picture is billed by the piece, on top of the two model calls
    expect((await record()).costUsd).toBeGreaterThanOrEqual(0.1)
  })

  it('says what is missing when there is no OpenAI key', async () => {
    const key = process.env.OPENAI_API_KEY
    delete process.env.OPENAI_API_KEY
    try {
      await press('generate')
    } finally {
      process.env.OPENAI_API_KEY = key
    }
    expect(messages().join()).toContain('OPENAI_API_KEY is not set')
    expect(await record()).toMatchObject({ status: 'review' })
  })

  it('returns the buttons when the prompt could not be written', async () => {
    vi.mocked(suggestPicture).mockReset().mockRejectedValue(new Error('overloaded'))
    await press('prompt')
    expect(messages().join()).toContain('The prompt was not written')
    await press('publish')
    expect((await post())._status).toBe('published')
  })

  it('takes one photo of an album', async () => {
    await press('photo')
    await Promise.all([sendPhoto(), sendPhoto(), sendPhoto()])
    expect(await media()).toHaveLength(1)
  })

  it('draws a picture without the model, replaces it and removes it with its file', async () => {
    await press('pattern')
    const [first] = await media()
    expect(first).toMatchObject({ width: 1800, height: 1200, mimeType: 'image/png' })
    expect(describePhoto).not.toHaveBeenCalled()

    await press('pattern', 2)
    const [second, ...others] = await media()
    expect(others).toHaveLength(0)
    expect(second.id).not.toBe(first.id)
    expect(onDisk(first.filename!)).toBe(false)
    expect(onDisk(second.filename!)).toBe(true)

    await press('nocover', 3)
    expect((await post()).cover ?? null).toBeNull()
    expect(await media()).toHaveLength(0)
  })

  it('survives an edit of the text and is published with the article', async () => {
    await press('pattern')
    await press('edit', 2)
    await write('Make it shorter')
    await press('publish', 3)
    expect(await post()).toMatchObject({ title: 'Second title', _status: 'published' })
    expect((await post()).cover).toBeTruthy()
  })

  it('does not hide that the text was changed by hand', async () => {
    await payload.update({ collection: 'posts', id: postId, data: { title: 'By hand' } })
    await press('pattern')
    expect((await post()).title).toBe('By hand')
    await press('edit', 2)
    await write('Make it shorter')
    expect(reviseArticle).not.toHaveBeenCalled()
  })

  it('keeps a picture that was chosen in the admin', async () => {
    const own = await payload.create({
      collection: 'media',
      data: { alt: 'Own' },
      file: {
        data: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="9" height="9"/>'),
        mimetype: 'image/svg+xml',
        name: 'cover-own.svg',
        size: 70,
      },
    })
    await payload.update({ collection: 'posts', id: postId, data: { cover: own.id } })
    await press('nocover')
    expect((await post()).cover ?? null).toBeNull()
    expect(await media()).toHaveLength(1)
  })

  it('explains a bad photo and leaves the draft as it was', async () => {
    vi.mocked(downloadTelegramFile).mockResolvedValueOnce(Buffer.from('not a photo'))
    await press('photo')
    await sendPhoto()
    expect(messages().join()).toContain('could not be read')
    expect(await record()).toMatchObject({ status: 'review', version: 1 })
    expect(await media()).toHaveLength(0)
  })

  it('works without the description of the model: the title is used', async () => {
    vi.mocked(describePhoto).mockRejectedValueOnce(new Error('overloaded'))
    await press('photo')
    await sendPhoto()
    expect((await media())[0].alt).toBe('First title')
  })

  it('does not take a photo nobody asked for; the wait can be cancelled', async () => {
    await sendPhoto()
    await press('photo')
    await write('Hello')
    expect(reviseArticle).not.toHaveBeenCalled()
    await press('cancel')
    await sendPhoto()
    expect(await media()).toHaveLength(0)
    expect((await record()).status).toBe('review')
  })
})
