// Turns the search answer into notes with numbered sources. The numbers and addresses come
// from the citations the API attached, never from the model's text: a link the model typed
// itself is not a source.

import { sourceKind, type SourceKind, type WatchedSource } from './watchlist'

export type NewsSource = {
  /** Short id used in the notes and by the topics: s1, s2… */
  id: string
  url: string
  title: string
  /** As the search engine reports it ("3 days ago", a date); null when unknown */
  age: string | null
  /** By domain, from the watchlist */
  kind: SourceKind
}

export type Findings = {
  /** The model's notes with [s1] marks after each supported statement */
  notes: string
  /** Only pages the notes actually cite */
  sources: NewsSource[]
}

export type FoundPage = { url: string; title: string | null; age: string | null }

/** The part of an AI SDK answer this file needs */
export type AnswerPart = {
  type: string
  text?: string
  citations?: Array<{ source: { sourceType: string; url?: string; title?: string } }>
}

export function collectFindings(
  content: AnswerPart[],
  pages: FoundPage[],
  watchlist: WatchedSource[] = [],
): Findings {
  const pageByUrl = new Map(pages.map((page) => [page.url, page]))
  const sources = new Map<string, NewsSource>()
  let notes = ''

  for (const part of content) {
    if (part.type !== 'text' || !part.text) continue
    notes += part.text
    const marks = new Set<string>()
    for (const { source } of part.citations ?? []) {
      if (source.sourceType !== 'url' || !source.url || !isWebUrl(source.url)) continue
      let known = sources.get(source.url)
      if (!known) {
        const page = pageByUrl.get(source.url)
        known = {
          id: `s${sources.size + 1}`,
          url: source.url,
          title: source.title || page?.title || new URL(source.url).hostname,
          age: page?.age ?? null,
          kind: sourceKind(source.url, watchlist),
        }
        sources.set(source.url, known)
      }
      marks.add(known.id)
    }
    for (const mark of marks) notes += ` [${mark}]`
  }

  return { notes: notes.trim(), sources: [...sources.values()] }
}

function isWebUrl(url: string): boolean {
  return URL.canParse(url) && ['http:', 'https:'].includes(new URL(url).protocol)
}
