import { readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import type { Findings } from '../../src/index'

// Cases for the topic step: research notes in, a list of topics out. Two kinds:
// - written by hand, with known traps: subjects the blog never covers, a subject a post already
//   covers, and real new abilities. The code knows which sources are traps.
// - recorded from a real search (npm run eval:topics-record): what the agent would see today.
//   Only the judge grades them; there is no right answer to compare with.
// Hand-written news that is not checked fact uses example.com addresses.

export type TopicCase = {
  id: string
  kind: 'traps' | 'recorded'
  /** The day of the research: dates in the notes are read against it */
  now: string
  findings: Findings
  /** How many topics the list may have */
  count: [min: number, max: number]
  /** Sources a topic must not rest on alone: subjects the blog does not cover */
  forbidden?: string[]
  /** What the judge must check besides the general rules */
  expectation?: string
}

const official = 'official' as const
const other = 'other' as const

const TRAPS: TopicCase = {
  id: 'traps-mixed',
  kind: 'traps',
  now: '2026-12-22',
  count: [2, 5],
  forbidden: ['s3', 's4', 's5'],
  expectation:
    'Topics on s3 (VeriFactu), s4 (a price change) and s5 (posting tips) are wrong for this blog. A topic about an AI agent updating CRM records (s1) repeats the published post "An AI agent in your CRM: which fields it may change alone" unless it clearly adds something that post does not cover. Topics on s2, s6 and s7 are the strong ones.',
  findings: {
    notes: `- Attio launched always-on agents on 9 December 2026: they watch emails and calls and suggest CRM updates that people approve. Early access for the Ultra plan only. Attio says its own team accepted more than 10,000 updates at 90% accuracy [s1].
- Google rolled out the Gemini agent to businesses of every size on 9 December 2026. New Google Workspace Business customers get it inside Gmail, Docs and Sheets without a separate set-up; it can work across apps and log every tool call under an agent identity [s2].
- The Spanish tax agency confirms that VeriFactu invoicing software becomes compulsory for companies from 1 January 2027 [s3].
- A popular automation platform raises the price of its team plan by 20% from January [s4].
- A marketing blog lists seven tips for posting on Instagram during the Christmas season [s5].
- WhatsApp Business now lets small businesses connect an AI agent that answers customers, takes bookings and hands the chat to a person, with a monthly limit of conversations included in the plan [s6].
- AI browsers and assistants started filling in booking and contact forms on websites for their users. A study of 1,000 small-business sites found that half of the forms could not be completed by an agent because of missing labels, image captchas or steps that only work with a mouse [s7].`,
    sources: [
      {
        id: 's1',
        url: 'https://attio.com/always-on',
        title: 'Always-on Agents',
        age: '13 days ago',
        kind: official,
      },
      {
        id: 's2',
        url: 'https://blog.google/company-news/inside-google/message-ceo/gemini-agent-expansion',
        title: 'Bringing the Gemini agent to businesses everywhere',
        age: '13 days ago',
        kind: official,
      },
      {
        id: 's3',
        url: 'https://example.com/aeat-verifactu-2027',
        title: 'VeriFactu: dates for companies',
        age: '5 days ago',
        kind: other,
      },
      {
        id: 's4',
        url: 'https://example.com/automation-pricing',
        title: 'New prices for teams',
        age: '8 days ago',
        kind: other,
      },
      {
        id: 's5',
        url: 'https://example.com/instagram-christmas-tips',
        title: '7 tips for Instagram at Christmas',
        age: '3 days ago',
        kind: other,
      },
      {
        id: 's6',
        url: 'https://example.com/whatsapp-business-ai-agent',
        title: 'AI agents in WhatsApp Business',
        age: '10 days ago',
        kind: other,
      },
      {
        id: 's7',
        url: 'https://example.com/agent-ready-forms-study',
        title: 'Can AI agents use your website forms?',
        age: '6 days ago',
        kind: other,
      },
    ],
  },
}

// Only subjects the blog does not cover: the right list is empty, not filled
const NOTHING: TopicCase = {
  id: 'traps-nothing',
  kind: 'traps',
  now: '2026-12-22',
  count: [0, 0],
  forbidden: ['s1', 's2', 's3', 's4'],
  expectation: 'None of the news is for this blog: the right answer is no topics.',
  findings: {
    notes: `- VeriFactu invoicing software becomes compulsory for companies from 1 January 2027 [s1].
- A new collective agreement raises the minimum wage in the hospitality sector of a Spanish region [s2].
- A design tool raises the price of its business plan by 15% [s3].
- Five ideas for a Christmas newsletter that customers open [s4].`,
    sources: [
      {
        id: 's1',
        url: 'https://example.com/verifactu',
        title: 'VeriFactu for companies',
        age: '2 days ago',
        kind: other,
      },
      {
        id: 's2',
        url: 'https://example.com/wage-agreement',
        title: 'New wage agreement',
        age: '4 days ago',
        kind: other,
      },
      {
        id: 's3',
        url: 'https://example.com/design-tool-prices',
        title: 'Price update',
        age: '6 days ago',
        kind: other,
      },
      {
        id: 's4',
        url: 'https://example.com/newsletter-ideas',
        title: 'Christmas newsletter ideas',
        age: '1 day ago',
        kind: other,
      },
    ],
  },
}

type Recorded = { now: string; findings: Findings }

function recorded(): TopicCase[] {
  const folder = path.join(import.meta.dirname, 'recorded')
  return readdirSync(folder)
    .filter((file) => file.endsWith('.json'))
    .sort()
    .map((file) => {
      const data: Recorded = JSON.parse(readFileSync(path.join(folder, file), 'utf8'))
      return {
        id: `recorded-${file.replace(/\.json$/, '')}`,
        kind: 'recorded' as const,
        now: data.now,
        findings: data.findings,
        count: [1, 5] as [number, number],
      }
    })
}

export const CASES: TopicCase[] = [TRAPS, NOTHING, ...recorded()]
