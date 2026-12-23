import { randomInt } from 'node:crypto'
import type { Payload } from 'payload'
import { DEFAULT_MODEL } from 'agent-site-blog-writer'
import {
  describePhoto,
  drawPattern,
  generatePicture,
  PICTURE_MODEL,
  USD_PER_PICTURE,
  PhotoError,
  preparePhoto,
  suggestPicture,
  type AltText,
  type PatternColors,
} from 'agent-site-blog-writer'
import { downloadTelegramFile } from '@/lib/telegram'
import type { Post, WriterArticle } from '@/payload-types'
import { addSpend, readState, saveCover } from '../articleRecord'
import { findPost } from './publishDraft'
import { OwnerError, paidModel } from '../paidModel'

// Haiku called a key cabinet "revistero" (a magazine rack) and counted key tags as keys
const ALT_MODEL = 'claude-sonnet-5-5'

// The colours of the site (src/styles/_tokens.scss)
const COLORS: PatternColors = {
  ink: '#0b0b0c',
  paper: '#ffffff',
  soft: '#f2f1ec',
  main: '#2436d8',
  accent: '#c6ff3a',
}
const PATTERN_ALT: AltText = {
  en: 'Geometric pattern of blue, black and white blocks',
  es: 'Composición geométrica de bloques azules, negros y blancos',
}

type Picture = { data: Buffer; mimetype: 'image/jpeg' | 'image/png'; alt: AltText }

/** What the draft should have on top; a pattern is a new one every time */
export type CoverChoice =
  { kind: 'photo'; fileId: string } | { kind: 'generated' } | { kind: 'pattern' } | { kind: 'none' }

/** Puts the cover into the draft and returns the record with a new version number */
export async function changeCover(
  payload: Payload,
  record: WriterArticle,
  post: Post,
  choice: CoverChoice,
): Promise<WriterArticle> {
  const picture = await makePicture(payload, record, choice)
  const cover = picture ? await upload(payload, post.id, picture) : null
  try {
    // Asked again: describing a photo takes seconds, enough to publish the post in the admin
    if ((await findPost(payload, post.id))?._status !== 'draft') {
      throw new OwnerError('The post was published or deleted in the admin meanwhile.')
    }
    await payload.update({
      collection: 'posts',
      id: post.id,
      data: { cover, _status: 'draft' },
      depth: 0,
    })
  } catch (error) {
    if (cover) await removeFile(payload, cover)
    throw error
  }
  const saved = await saveCover(payload, record, post, cover)

  // Only a picture of the agent itself: one chosen in the admin may be in use elsewhere
  const old = idOf(record.cover)
  if (old && old !== cover) await removeFile(payload, old)
  return saved
}

async function makePicture(
  payload: Payload,
  record: WriterArticle,
  choice: CoverChoice,
): Promise<Picture | null> {
  if (choice.kind === 'none') return null
  if (choice.kind === 'pattern') {
    const data = await drawPattern(randomInt(2 ** 32), COLORS)
    return { data, mimetype: 'image/png', alt: PATTERN_ALT }
  }
  if (choice.kind === 'generated') {
    const data = await preparePhoto(await drawPicture(payload, record))
    return { data, mimetype: 'image/jpeg', alt: await altFor(payload, record, data) }
  }
  const photo = await downloadTelegramFile(choice.fileId)
  if (!photo) throw new OwnerError('The photo did not arrive from Telegram. Please send it again.')
  const data = await preparePhoto(photo).catch((error) => {
    throw error instanceof PhotoError ? new OwnerError(error.message) : error
  })
  return { data, mimetype: 'image/jpeg', alt: await altFor(payload, record, data) }
}

/** The prompt of picturePrompt, drawn by an image model. PAID: about $0.10 */
async function drawPicture(payload: Payload, record: WriterArticle): Promise<Buffer> {
  const apiKey = process.env.OPENAI_API_KEY
  if (!apiKey) throw new OwnerError('OPENAI_API_KEY is not set on the server.')
  const prompt = await picturePrompt(payload, record) // also checks the budget
  const picture = await generatePicture(prompt, { apiKey })
  await addSpend(payload, record.id, 'cover', [], PICTURE_MODEL, 0, USD_PER_PICTURE)
  return picture
}

/** The model looks at the photo (about half a cent). Without it the cover still works */
async function altFor(payload: Payload, record: WriterArticle, photo: Buffer): Promise<AltText> {
  const { english, spanish } = readState(record)
  const titles = { en: english.title, es: spanish.title }
  try {
    const config = await paidModel(payload, ALT_MODEL)
    const { alt, usage } = await describePhoto({ photo, articleTitle: english.title }, config)
    await addSpend(payload, record.id, 'cover', [usage], ALT_MODEL)
    return alt
  } catch (error) {
    payload.logger.error({ err: error }, 'Cover photo was not described')
    return titles
  }
}

/** A prompt the owner takes to any image generator; the result comes back as a photo */
export async function picturePrompt(payload: Payload, record: WriterArticle): Promise<string> {
  const config = await paidModel(payload, DEFAULT_MODEL)
  const { prompt, usage } = await suggestPicture(
    {
      article: readState(record).english,
      brandColors:
        'main cobalt blue, dark details black, surfaces white and light grey, accent lime',
    },
    config,
  )
  await addSpend(payload, record.id, 'cover', [usage], DEFAULT_MODEL)
  return prompt
}

async function upload(payload: Payload, postId: number, { data, mimetype, alt }: Picture) {
  const extension = mimetype === 'image/png' ? 'png' : 'jpg'
  const { id } = await payload.create({
    collection: 'media',
    locale: 'en',
    data: { alt: alt.en },
    // A new name every time: browsers and next/image keep the old picture under the old one
    file: { data, mimetype, size: data.length, name: `cover-${postId}-${Date.now()}.${extension}` },
  })
  await payload.update({ collection: 'media', id, locale: 'es', data: { alt: alt.es } })
  return id
}

async function removeFile(payload: Payload, id: number): Promise<void> {
  await payload
    .delete({ collection: 'media', id })
    .catch((error) => payload.logger.error({ err: error }, 'Old cover was not deleted'))
}

function idOf(cover: WriterArticle['cover']): number | undefined {
  return (typeof cover === 'object' ? cover?.id : cover) ?? undefined
}
