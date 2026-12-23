import { escapeHtml, type Button } from '@/lib/telegram'
import type { WriterArticle } from '@/payload-types'
import { buttonData } from '../approval/messages'
import type { SuggestedTopic } from './findTopics'
import type { ChosenTopic } from './writeDraft'

type Message = { html: string; buttons: Button[][] }
type Target = Pick<WriterArticle, 'id' | 'version'>

// Five topics must fit into one Telegram message (4096 characters)
const MAX_ANGLE = 280
const MAX_REASON = 160
const MAX_QUERY = 80

export function topicsMessage(
  record: Target & Pick<WriterArticle, 'topics'>,
  heading = '💡 <b>What should the next article be about?</b>',
): Message {
  const topics = (record.topics ?? []) as unknown as SuggestedTopic[]
  const lines = topics.map(
    (topic, index) =>
      `<b>${index + 1}. ${escapeHtml(topic.title)}</b>\n${escapeHtml(cut(topic.angle, MAX_ANGLE))}${topic.searchQuery ? `\n🔎 <code>${escapeHtml(cut(topic.searchQuery, MAX_QUERY))}</code>` : ''}\n<i>${escapeHtml(cut(topic.whyNow, MAX_REASON))}</i>`,
  )
  const numbers = topics.map((_, index) => ({
    text: String(index + 1),
    data: buttonData({ action: 'topic', ...target(record), option: index }),
  }))
  return {
    html: [heading, ...lines].join('\n\n'),
    buttons: [...(numbers.length > 0 ? [numbers] : []), ...otherChoices(record)],
  }
}

/** The one question that makes the article the owner's own */
export function questionMessage(record: Target, topic: ChosenTopic): Message {
  return {
    html: `✍️ <b>${escapeHtml(topic.title)}</b>\n\n${escapeHtml(topic.ownerQuestion)}\n\nAnswer in one message, in any language. The article will claim only what you write here.`,
    buttons: [
      [{ text: '⏭ Write without my experience', data: press(record, 'noanswer') }],
      [{ text: '← Back to the topics', data: press(record, 'back') }],
    ],
  }
}

export function failedMessage(
  record: Target & Pick<WriterArticle, 'topic'>,
  what: string,
  reason: string,
): Message {
  // Everything finished before the error is saved, so writing goes on from there
  const answered = Boolean((record.topic as unknown as ChosenTopic | null)?.ownerAnswer)
  return {
    html: `❌ ${what} ${escapeHtml(reason)}`,
    buttons: [
      ...(answered ? [[{ text: '🔁 Go on writing', data: press(record, 'retry') }]] : []),
      ...otherChoices(record),
    ],
  }
}

function otherChoices(record: Target): Button[][] {
  return [
    [{ text: '🔄 Other topics', data: press(record, 'more') }],
    [{ text: '✏️ My own subject', data: press(record, 'own') }],
    [{ text: 'Not this time', data: press(record, 'drop') }],
  ]
}

function press(
  record: Target,
  action: 'noanswer' | 'back' | 'retry' | 'more' | 'own' | 'drop',
): string {
  return buttonData({ action, ...target(record) })
}

function target({ id, version }: Target): Target {
  return { id, version }
}

function cut(text: string, length: number): string {
  return text.length > length ? `${text.slice(0, length - 1).trimEnd()}…` : text
}
