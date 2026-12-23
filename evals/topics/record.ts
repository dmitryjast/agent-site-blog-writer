import { existsSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { DEFAULT_MODEL, searchNews } from '../../src/index'
import { AUDIENCE, AVOID, DIRECTIONS, WATCHLIST } from '../fixtures/democompany/blog'

// Records today's research, as the agent does it, into recorded/<day>.json: a new case for
// eval:topics with the news of that day. PAID: the search runs (about $0.10). Needs
// ANTHROPIC_API_KEY in .env.
//
//   npm run eval:topics-record

const apiKey = process.env.ANTHROPIC_API_KEY
if (!apiKey) throw new Error('ANTHROPIC_API_KEY is not set')
const now = new Date()

const research = await searchNews(
  { directions: DIRECTIONS, audience: AUDIENCE, avoid: AVOID, watchlist: WATCHLIST, now },
  { model: DEFAULT_MODEL, apiKey },
)

const day = now.toISOString().slice(0, 10)
// A second recording on the same day is kept next to the first, to compare them
let file = path.join(import.meta.dirname, 'recorded', `${day}.json`)
for (let index = 2; existsSync(file); index++) {
  file = path.join(import.meta.dirname, 'recorded', `${day}-${index}.json`)
}
writeFileSync(
  file,
  JSON.stringify(
    {
      now: day,
      queries: research.queries,
      findings: { notes: research.notes, sources: research.sources },
    },
    null,
    2,
  ) + '\n',
)
const kinds = research.sources.map((source) => source.kind)
console.log(
  `${research.sources.length} sources (official ${kinds.filter((kind) => kind === 'official').length}, expert ${kinds.filter((kind) => kind === 'expert').length}), ${research.queries.length} searches → ${file}`,
)
for (const problem of research.problems) console.log(`  ! ${problem}`)
