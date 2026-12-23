import type { LanguageModelUsage } from 'ai'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import {
  choosePages,
  collectFacts,
  DEFAULT_MODEL,
  estimateCostUsd,
  findOriginals,
  planQueries,
  produceArticle,
  readPage,
  searchNews,
  suggestTopics,
  translateArticle,
  withAddresses,
  type Article,
  type NewsSource,
  type PageText,
  type Topic,
} from '../../src/index'
import {
  AUDIENCE,
  AVOID,
  CATEGORIES,
  COMPANY,
  DIRECTIONS,
  PAGES,
  POSTS,
  SITE,
  WATCHLIST,
} from '../../evals/fixtures/democompany/blog'

// The agent's two halves for the demo company (DemoCompany), from the terminal. PAID.
//
//   npm run try                                  news search → up to 5 topics (about $0.20)
//   npm run try -- topics "AI receptionists"     topics about your own subject
//   npm run try -- write 1                       topic 1 → sources → facts → EN + ES (about $0.40)
//   npm run try -- write 1 "We set this up for a clinic in March"   with the owner's answer
//
// Needs ANTHROPIC_API_KEY in .env. Topics are kept in examples/cli/out/topics.json for `write`;
// the article goes to examples/cli/out/<slug>.en.md and .es.md (the folder is git-ignored).
// The host application does the same with its own storage and the owner's approval in between.

const apiKey = process.env.ANTHROPIC_API_KEY
if (!apiKey) {
  console.error('Set ANTHROPIC_API_KEY in .env')
  process.exit(1)
}
const WRITER = 'claude-sonnet-5-5' // chooses topics and writes; search and facts use DEFAULT_MODEL
const cheap = { provider: 'anthropic' as const, model: DEFAULT_MODEL, apiKey }
const writer = { provider: 'anthropic' as const, model: WRITER, apiKey }
const out = path.join(import.meta.dirname, 'out')
mkdirSync(out, { recursive: true })
const saved = path.join(out, 'topics.json')

type Saved = { topics: Topic[]; sources: NewsSource[] }
let costUsd = 0
const spend = (usage: LanguageModelUsage | LanguageModelUsage[] | null, model: string) => {
  for (const item of [usage ?? []].flat()) costUsd += estimateCostUsd(item, model)
}

const [command = 'topics', ...rest] = process.argv.slice(2)
const now = new Date()
const started = Date.now()

if (command === 'topics') {
  const subject = rest.join(' ') || undefined
  const plan = subject ? await planQueries({ subject, audience: AUDIENCE, now }, cheap) : null
  if (plan) spend(plan.usage, DEFAULT_MODEL)
  const research = await searchNews(
    {
      directions: DIRECTIONS,
      audience: AUDIENCE,
      avoid: AVOID,
      watchlist: WATCHLIST,
      subject,
      queries: plan?.queries.map((item) => item.query),
      now,
    },
    cheap,
  )
  spend(research.usage, DEFAULT_MODEL)
  costUsd += research.queries.length * 0.01 // web search: $10 per 1,000
  const { topics, rejected, usage } = await suggestTopics(
    {
      findings: research,
      company: COMPANY,
      posts: POSTS,
      categories: CATEGORIES,
      audience: AUDIENCE,
      avoid: AVOID,
      now,
      subject,
    },
    writer,
  )
  spend(usage, WRITER)
  writeFileSync(saved, JSON.stringify({ topics, sources: research.sources }, null, 2) + '\n')

  topics.forEach((topic, index) => {
    console.log(`\n${index + 1}. ${topic.title}\n   ${topic.angle}\n   🔎 ${topic.searchQuery}`)
    console.log(`   Insight: ${topic.insight}\n   Question for the owner: ${topic.ownerQuestion}`)
  })
  if (!topics.length) console.log('\nNothing worth an article this time.')
  for (const item of rejected) console.log(`  ✗ ${item.title}: ${item.reason}`)
  console.log(`\n${research.sources.length} sources, ${research.queries.length} searches.`)
  console.log(topics.length ? 'Next: npm run try -- write <number> ["your answer"]' : '')
} else if (command === 'write') {
  const { topics, sources }: Saved = JSON.parse(readFileSync(saved, 'utf8'))
  const topic = topics[Number(rest[0]) - 1]
  if (!topic) throw new Error(`No topic ${rest[0]}: run "npm run try" first`)
  const ownerAnswer =
    rest.slice(1).join(' ') ||
    'The owner gave no example. Do not claim any experience, client, project or habit of the company; give the practical advice as advice.'

  console.log(`Writing “${topic.title}”: sources, facts, then both languages. A few minutes.`)
  const originals = await findOriginals(
    { ...topic, audience: AUDIENCE, watchlist: WATCHLIST, now },
    cheap,
  )
  spend(originals.usage, DEFAULT_MODEL)
  costUsd += originals.queries.length * 0.01
  const news = sources.filter((source) => topic.sourceIds.includes(source.id))
  const pages: PageText[] = []
  for (const url of choosePages(originals.sources, news, 12)) {
    if (pages.length === 6) break
    // Many sites refuse robots: the article is written from the pages that can be read
    await readPage(url).then(
      (page) => pages.push(page),
      () => console.log(`  not read: ${url}`),
    )
  }
  const { facts, usage } = await collectFacts({ ...topic, pages, watchlist: WATCHLIST }, cheap)
  spend(usage, DEFAULT_MODEL)
  console.log(`${pages.length} pages read, ${facts.length} facts proven by quotes.`)
  if (facts.length < 4) throw new Error('Too few facts for a solid article: choose another topic')

  const sitePages = [...PAGES, ...POSTS.map(({ path, title }) => ({ path, title }))]
  const brief = {
    ...topic,
    company: COMPANY,
    audience: AUDIENCE,
    now,
    ownerAnswer,
    facts,
    pages: sitePages,
    example: readFileSync(
      path.join(import.meta.dirname, '../../evals/fixtures/democompany/example.en.md'),
      'utf8',
    ),
  }
  const english = await produceArticle(brief, writer)
  spend(english.usage, WRITER)
  const spanishPages = sitePages.map((page) => ({ ...page, address: `/es${page.path}` }))
  const spanish = await translateArticle(
    {
      source: english.source,
      facts,
      pages: spanishPages,
      ownerAnswer,
      searchQuery: topic.searchQuery,
      example: readFileSync(
        path.join(import.meta.dirname, '../../evals/fixtures/democompany/example.es.md'),
        'utf8',
      ),
    },
    writer,
  )
  spend(spanish.usage, WRITER)

  const slug = english.article.title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
  const save = (article: Article, language: string) => {
    const file = path.join(out, `${slug}.${language}.md`)
    const text = `# ${article.title}\n\n> ${article.excerpt}\n\nSearch: ${article.metaTitle} — ${article.metaDescription}\n\n${article.body}\n`
    writeFileSync(file, text.replaceAll('](/', `](${SITE}/`))
    return file
  }
  console.log(`\n${save(english.article, 'en')}`)
  console.log(save(withAddresses(spanish.source, { facts, pages: spanishPages }), 'es'))
  const notes = [...english.openProblems, ...spanish.openProblems.map((note) => `Spanish: ${note}`)]
  console.log(`\nFixed after the critic: ${english.findings.length} findings.`)
  for (const note of notes) console.log(`  Worth a look: ${note}`)
} else {
  console.error(
    'Usage: npm run try [-- topics "subject"] | npm run try -- write <number> ["answer"]',
  )
  process.exit(1)
}

console.log(`\n${((Date.now() - started) / 1000).toFixed(0)} s, about $${costUsd.toFixed(2)}`)
