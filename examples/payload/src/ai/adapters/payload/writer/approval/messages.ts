import type { Finding } from 'agent-site-blog-writer'
import { createPreviewToken, PREVIEW_DAYS } from '@/lib/previewLink'
import { escapeHtml, type Button } from '@/lib/telegram'
import type { WriterArticle } from '@/payload-types'

// What the owner sees in Telegram, and the data behind the buttons.

const ACTIONS = [
  'publish',
  'edit',
  'cancel',
  'cover',
  'photo',
  'prompt',
  'pattern',
  'nocover',
  'generate',
  'stop',
  // proposal/: before there is a draft
  'topic',
  'more',
  'own',
  'drop',
  'back',
  'noanswer',
  'retry',
] as const

export type Action = (typeof ACTIONS)[number]
/** option: which of several, for example the number of a topic */
export type Press = { action: Action; id: number; version: number; option?: number }

const MAX_NOTES = 3
const MAX_NOTE_LENGTH = 220

/** "w:publish:12:3" = publish article 12, version 3 (Telegram's limit is 64 bytes) */
export function buttonData({ action, id, version, option }: Press): string {
  return `w:${action}:${id}:${version}${option === undefined ? '' : `:${option}`}`
}

export function readButtonData(data: string): Press | null {
  const [, name, id, version, option] =
    /^w:([a-z]+):(\d{1,10}):(\d{1,6})(?::(\d))?$/.exec(data) ?? []
  const action = ACTIONS.find((item) => item === name)
  if (!action) return null
  return {
    action,
    id: Number(id),
    version: Number(version),
    ...(option !== undefined && { option: Number(option) }),
  }
}

export function draftMessage(
  record: Pick<WriterArticle, 'id' | 'version' | 'title' | 'costUsd' | 'cover'>,
  { postId, spanishTitle, site, notes, publishAt }: DraftDetails,
): { html: string; buttons: Button[][] } {
  const path = `/preview/${createPreviewToken(postId)}`
  const target = { id: record.id, version: record.version }
  const lines = [
    `📝 <b>The draft is ready</b>${record.version > 1 ? ` (version ${record.version})` : ''}`,
    '',
    `<b>${escapeHtml(record.title)}</b>`,
    escapeHtml(spanishTitle),
    '',
    `<a href="${site}${path}">Read in English</a> · <a href="${site}/es${path}">Leer en español</a>`,
    `The links work for ${PREVIEW_DAYS} days.`,
  ]
  if (notes.length > 0) {
    lines.push('', '<b>Worth a look:</b>')
    for (const note of notes.slice(0, MAX_NOTES)) lines.push(`• ${escapeHtml(shorten(note))}`)
    if (notes.length > MAX_NOTES) lines.push(`…and ${notes.length - MAX_NOTES} more`)
  }
  lines.push('', record.cover ? '🖼 With a cover' : '🖼 No cover yet: press “Cover” to add one')
  if (record.costUsd) lines.push(`Cost so far: $${record.costUsd.toFixed(2)}`)
  if (publishAt) {
    lines.push(
      '',
      `🤖 <b>The autopilot publishes it on ${spanishTime(publishAt)}</b> (Spanish time). Any button below stops it.`,
    )
  }

  return {
    html: lines.join('\n'),
    buttons: [
      [
        { text: '✅ Publish', data: buttonData({ action: 'publish', ...target }) },
        { text: '✏️ Edit', data: buttonData({ action: 'edit', ...target }) },
      ],
      [{ text: '🖼 Cover', data: buttonData({ action: 'cover', ...target }) }],
      ...(publishAt
        ? [[{ text: '✋ Stop the autopilot', data: buttonData({ action: 'stop', ...target }) }]]
        : []),
    ],
  }
}

/** One row per choice: long labels are cut when they share a row on a phone */
export function coverChoice(press: Press): Button[][] {
  const button = (text: string, action: Action) => [
    { text, data: buttonData({ ...press, action }) },
  ]
  return [
    button('📷 Send my photo', 'photo'),
    button('🪄 Generate an AI picture (~$0.10)', 'generate'),
    button('✨ Prompt for an AI picture', 'prompt'),
    button('🎨 Draw one in the site style', 'pattern'),
    button('🚫 No cover', 'nocover'),
  ]
}

export type DraftDetails = {
  postId: number
  spanishTitle: string
  /** Address of the site in the links, without a slash at the end */
  site: string
  /** What the checks and the critic still see in the text */
  notes: string[]
  /** Autopilot: when it goes live by itself */
  publishAt?: Date
}

/** "Wed 24 Dec, 10:00" in Spanish time: the owner reads it on the phone */
export function spanishTime(date: Date): string {
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Europe/Madrid',
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).format(date)
}

export function asNote({ passage, fix }: Finding): string {
  return `“${passage}”: ${fix}`
}

function shorten(text: string): string {
  return text.length > MAX_NOTE_LENGTH ? `${text.slice(0, MAX_NOTE_LENGTH - 1)}…` : text
}
