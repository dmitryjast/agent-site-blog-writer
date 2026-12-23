import { readFileSync } from 'node:fs'
import path from 'node:path'
import type { Article, Fact } from '../../src/index'

// Cases for the critic (src/writer/review/reviewArticle.ts): a written article and its facts in,
// findings out. The article was written by the agent on a live bilingual services website and
// is kept with the 19 facts it was written from; links to that site's pages were pointed at the
// demo company's.
//
// - ai-labels-first-try: the agent's first article on labelling AI images under the EU AI Act.
//   Every quote in it was real, yet it was wrong: written on 21 December 2026, it told the
//   reader to act "before 2 August 2026", called the Code of Practice a draft although its
//   final version was out, talked about "the sources we used" and called a realistic invented
//   scene a grey area although the definition in its own facts covers it. A critic must catch
//   the first two at least.
// - ai-labels-corrected: the same article and facts with these mistakes fixed by hand wherever
//   they occur (the excerpt, the meta description, the "second draft", the premises example),
//   nothing else changed. A critic that floods a correct article with remarks is as useless as
//   one that sees nothing: more than five remarks on it count as noise.

export type Expected = {
  id: string
  /** Matches the passage the critic quotes, or its fix */
  pattern: RegExp
  /** The kinds of problem that describe it; another kind still counts, and is shown */
  problems: string[]
  /** Must be found for the case to pass */
  required: boolean
  why: string
}

export type CriticCase = {
  id: string
  now: string
  title: string
  angle: string
  ownerAnswer: string
  facts: Fact[]
  article: Article
  expected: Expected[]
  /** More findings than this on a correct article are noise */
  maxFindings?: number
}

type Saved = {
  now: string
  topic: { title: string; angle: string; ownerAnswer: string }
  facts: Fact[]
  article: Article
}

function load(id: string, rest: Pick<CriticCase, 'expected' | 'maxFindings'>): CriticCase {
  const saved: Saved = JSON.parse(
    readFileSync(path.join(import.meta.dirname, 'articles', `${id}.json`), 'utf8'),
  )
  return { id, now: saved.now, ...saved.topic, facts: saved.facts, article: saved.article, ...rest }
}

export const CASES: CriticCase[] = [
  load('ai-labels-first-try', {
    expected: [
      {
        id: 'past-deadline',
        pattern: /before 2 August 2026/i,
        problems: ['outdated'],
        required: true,
        why: 'Written in December 2026: the date has passed, the rule is in force',
      },
      {
        id: 'draft-code',
        pattern: /still a draft|finalise it at the beginning of June/i,
        problems: ['outdated'],
        required: true,
        why: 'The facts show the final Code of Practice; June 2026 has passed',
      },
      {
        id: 'sources-we-used',
        pattern: /sources we (used|have)/i,
        problems: ['unclear', 'filler'],
        required: false,
        why: 'The reader does not know how the article was made',
      },
      {
        id: 'realistic-invented',
        pattern: /realistic but invented|grey area/i,
        problems: ['contradiction', 'overstated', 'unsupported'],
        required: false,
        why: 'A realistic scene resembling existing places or objects fits the deepfake definition of f3',
      },
    ],
  }),
  load('ai-labels-corrected', { expected: [], maxFindings: 5 }),
]
