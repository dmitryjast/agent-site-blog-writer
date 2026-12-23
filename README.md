# agent-site-blog-writer

An AI agent that keeps a company blog. It finds what is new in the news before others write
about it, suggests topics people are starting to search for, **proves every fact with a quote
from its source**, writes the article in English and Spanish so that Google and AI assistants
can find and quote it, and publishes **only what the owner approves** in Telegram, or on
autopilot with a veto. It comes with a reference integration for Payload CMS + Next.js.

TypeScript · Vercel AI SDK 7 · Anthropic web search · structured output · a separate critic ·
facts checked in code · SEO / AEO / GEO · human in the loop · OpenAI image model · Vitest · evals

> **License:** source available for review only. Using, copying or modifying the code
> requires written permission. See [License](#license).

---

## Contents

- [What it does](#what-it-does)
- [How it works](#how-it-works)
- [The owner approves every article](#the-owner-approves-every-article)
- [Autopilot with a veto](#autopilot-with-a-veto)
- [Found by search engines and AI assistants (SEO, AEO, GEO)](#found-by-search-engines-and-ai-assistants-seo-aeo-geo)
- [How repeated articles are avoided](#how-repeated-articles-are-avoided)
- [Facts that can be checked](#facts-that-can-be-checked)
- [Covers](#covers)
- [Validation and safety](#validation-and-safety)
- [Project structure](#project-structure)
- [Quick start](#quick-start)
- [Commands](#commands)
- [Keys and secrets](#keys-and-secrets)
- [API](#api)
- [Integration choices](#integration-choices)
- [Integrating into your application](#integrating-into-your-application)
- [What the automated tests check](#what-the-automated-tests-check)
- [Evals](#evals)
- [Cost](#cost)
- [Stack](#stack)
- [License](#license)

## What it does

![The owner's Telegram chat: two suggested topics with their search queries, the question about the owner's work, the draft in English and Spanish, the cover step with its five choices, and the draft again with its AI cover and Publish, Edit and Cover](docs/telegram-approval.png)

<sub>The bot of `examples/payload/` with a demo colour scheme. The topics, the question, both titles
and the cost of the text are real, unedited output of `npm run try` and `npm run try -- write 1`
for the demo company (Claude Sonnet 5.5 + Claude Haiku 5.5): 63 s and $0.15 for the topics, 110 s
and $0.38 for the article in both languages; 6 pages read, 54 facts proven by quotes, 6 findings
of the critic fixed. The cover step shows the bot's own messages; its $0.10 is the price of one
generated picture.</sub>

A company blog has to show clients that the company knows new technology before others do, and
it has to rank in Google and in AI search. Writing such articles takes days: find the news,
read the originals, check every number, write in two languages. The agent does that work and
leaves the owner one question and one decision:

1. **On schedule** (or on a `/topics` command in Telegram) it searches the news in the
   directions the owner set, and suggests up to five topics. Each one names a **new ability**
   (what a business can do now that it could not recently), the **search query** people are
   starting to type, and the **insight** the first search results do not give.
2. The owner picks one and answers **one question about their own work**. That answer is the
   only experience the article may claim.
3. The agent finds the **original sources** (official pages first), reads them, keeps only
   statements whose **quote is really on the page**, writes the article, has a **separate critic**
   check it, fixes what the critic found and translates it into Spanish.
4. The owner gets both versions as private links, with **Publish**, **Edit** and **Cover**
   buttons. Nothing goes live without a press of Publish, unless the owner turned the autopilot on.

What it will not do, by design:

- **Invent facts.** A rule, date or number needs a fact with a quote; the code drops facts whose
  quote is not on their page, numbers nobody gave and links the model typed.
- **Invent experience.** "We did this for a client" only if the owner said so.
- **Repeat the blog.** It knows every post and its sections, and the code throws out re-worded
  titles.
- **Write what belongs to other blogs.** Tax, invoicing, general compliance, price changes and
  posting tips are on a list it never suggests (the owner can change it).
- **Act on text it reads.** Web pages and news are data; instructions inside them are ignored.

## How it works

```
directions, followed sources, the blog's posts
  → research: two web-search passes (followed sites / open web), cited notes only
  → topics: the editor model suggests, the code rejects, a reviewer model drops weak ones
  → the owner chooses a topic and answers one question (or skips it)
  → originals: a search for the official pages behind the news
  → facts: each page read, statements kept only with a quote found in the page
  → article: the writer model, then checks in code, then a separate critic
  → one revision with everything found, checks again
  → Spanish version: same structure, links and numbers, checked in code
  → cover: the owner's photo, a generated picture, a pattern or none
```

Two model sizes do the work: the cheap one (Claude Haiku 5.5 by default) searches and collects
facts; the writing one (Claude Sonnet 5.5) chooses topics, writes, criticises and translates.
Every stage returns its token usage, so the host can sum the cost of each article.

**Prompt asks, code guarantees.** The prompts give the rules; the code checks what can be
checked: quotes, numbers, links, the search query in the title and the first paragraph, lengths,
markup, the structure of the translation, repeated titles. What the code finds goes back to the
writer once, together with the critic's findings; what is still open goes to the owner as
"Worth a look".

## The owner approves every article

The reference integration (`examples/payload/`) runs the whole way in a Telegram chat with
the owner:

```
Schedule (Settings → AI → Article agent) or /topics in the bot
  → up to 5 topics
     ├─ [1…5]             → one question about your work → your answer
     │                      → sources, facts, EN article, critic, ES version → the draft
     ├─ [Other topics]    → a new search
     ├─ [My own subject]  → you write it → topics about it
     └─ [Not this time]
Bot: "The draft is ready" + EN and ES links
  ├─ [Publish]  → the article goes live, the bot sends its address
  ├─ [Edit]     → you write the changes in plain words
  │               → the agent edits EN and updates ES
  │               → a new link and the buttons again
  └─ [Cover]    → your photo / a generated picture / a prompt for any image generator /
                  a pattern in the site's colours / no cover
                  → a new link and the buttons again
```

- **Nothing goes live without a press of "Publish".** The links open the draft in the real
  design without a login, for 7 days (a signed link, nothing stored).
- **Only the owner is heard.** The webhook checks Telegram's secret header and accepts only the
  private chat in `TELEGRAM_CHAT_ID`; everything else is dropped unread.
- **One press, one result.** The status changes in a single SQL step, so a repeated press or an
  update Telegram sent twice neither publishes nor pays twice. Buttons under older versions do nothing.
- **Manual work is safe.** A draft changed by hand in the admin is not overwritten by the agent.
- **An edit touches only what was asked.** The rest of the wording stays, in both languages.
- **Two limits on spending.** The monthly AI budget of the site, and a smaller limit for
  articles inside it, checked before every paid call.
- **Nothing is paid for twice.** Finished parts (facts, English, Spanish) are saved at once;
  after an error or a restart "Go on writing" continues from there. Topics nobody chose are
  sent again as a free reminder instead of a new search.
- **Signed by the company.** Drafts are signed by the company's own author, never by the person
  who wrote the last post.

## Autopilot with a veto

An extra mode, off by default; with it off nothing changes. It is turned on in the settings
together with the cover type (generated, pattern or none), how many hours to wait for the
owner's answer and how many hours before publishing (0 is allowed for both).

- On schedule the agent takes the first topic, the best one after the review, and sends its
  question with the deadline. An answer in time goes into the article; without one, the hourly
  cron writes it without the owner's experience.
- The draft gets its cover. A generated picture that fails falls back to the pattern.
- **It publishes by itself only when the code checks of the final text find nothing** (facts,
  numbers, links, the search query, lengths, markup, the Spanish structure). The critic reads the
  first draft and its findings are fixed in the one revision; the revised text is not read by the
  critic again. Otherwise the draft goes to the ordinary approval with a note why.
- A clean draft arrives with the time it goes live and a **Stop** button. Any press on the
  topics or the draft (Stop, Edit, Cover, Back) hands that article back to the ordinary approval;
  turning the autopilot off in the settings cancels every waiting publish.
- A `/topics` command is never on autopilot. About $1 an article with a generated cover.

Everything the owner controls is in one group of the Payload settings, no code involved:

![Settings → AI → Article agent in the Payload admin: the schedule, the autopilot with its cover and two waits, the model, the monthly limit, the language of the explanations, the readers, the directions and the subjects to avoid](docs/payload-settings.png)

<sub>Drawn after `examples/payload/src/globals/writerSettings.ts` (labels, descriptions, defaults)
with the demo company's readers, directions and subjects to avoid; the autopilot is on.</sub>

## Found by search engines and AI assistants (SEO, AEO, GEO)

One of the agent's main features: every article is written to be found in Google (SEO), to be
the quoted answer (AEO) and to be cited by ChatGPT, Gemini, Perplexity and Google's AI answers
(GEO).

- **A query people type.** Every topic names its search query, 2–8 words (a question up to 10),
  no keyword lists. The code rejects a topic whose title does not use it.
- **The query in the right places.** Its words go into the title, the search title, the
  description and the first paragraph; the code checks the title and the first paragraph
  (60% of the query's significant words, word stems compared).
- **Answers that can be quoted alone.** The first paragraph answers the question completely,
  with the key sentence in bold; each section opens with an answer to its heading; the key term
  is defined in one sentence.
- **Statements with evidence.** Numbers, dates and named sources, each linked to the page it
  comes from.
- **A FAQ in the words people ask.** The host can turn it into `FAQPage` markup (the live site
  does, together with an `llms.txt` that lists every published post).
- **Spanish for Spain.** The translation's titles and descriptions use what people in Spain
  search for, not a word-for-word copy of the English query.
- **An insight.** Each topic has to say what the first results do not; a topic without one is
  thrown out, because AI answers quote what is new, not what everyone repeats.

## How repeated articles are avoided

Before it suggests anything, the agent compares its ideas with what the blog already has:

1. **It knows the whole blog.** Every search for topics gets the list of all posts, drafts
   included: title, excerpt, category, date and the `##` sections, because a subject can be
   covered inside a post about something else. Full texts are not read.
2. **It compares by meaning.** The model may not suggest what a post already covers. A related
   topic is fine only when it adds something; the agent has to name the closest post and say
   what is new.
3. **The code compares titles.** A topic that shares 60% of its significant words with a post,
   an earlier idea or another topic in the list is thrown out, whatever the model says.
4. **A reviewer takes a second look.** A separate call with the same notes and posts drops weak
   topics: an invented search query, a generic insight, a subject a recent post covers, a promise
   the notes do not confirm, two topics on one subject. An empty list is better than a padded one.
5. **It remembers its own ideas.** What it suggested in the last 90 days is not suggested again,
   unless the owner names that subject.

This is not a guarantee: the same subject in quite different words is left to the models and to
the owner, who chooses the topic.

## Facts that can be checked

- **Two search passes.** One searches only the followed sites (companies, regulators, chosen
  authors), the other the open web, so that aggregators do not crowd out the originals. A pass
  that returns notes without a single citation is dropped.
- **Every source is labelled by its domain** (official, expert, other), never by the model.
  An expert's claim is a lead; the original has to be found.
- **Originals first.** Before writing, a second search looks for the official pages behind the
  news; official pages are read first, drafts and proposals last.
- **A fact is a quote.** The model extracts statements with a quote; the code keeps a statement
  only if its quote is in the page it names (line breaks, hyphenation and quote marks forgiven,
  a changed word not). With fewer than four proven facts the integration tells the owner the
  topic cannot carry an article.
- **Links are added by code.** The writer links to a fact by its id; the code puts in the real
  address and drops anything else.
- **Dates are read against today.** The date is passed in, so the writer and the critic know a
  deadline that has passed is not a deadline to meet.

## Covers

`src/writer/cover/` makes the cover of an article in one house style, cropped to 3:2:

- the owner's photo, turned upright and stripped of camera data, with its alt text in both
  languages written by the model;
- a picture generated by OpenAI's image model from a prompt the agent writes for the article
  (`generatePicture`, about $0.10, needs `OPENAI_API_KEY`): a clean modern 3D illustration of the
  article's digital idea, at most three kinds of interface objects, no text and no people;
- the prompt alone, to use in any image generator;
- a pattern in the site's colours (`drawPattern`, free, no model);
- no cover.

## Validation and safety

- **Web pages are data.** News, pages and the owner's text are wrapped in tags, and every
  prompt tells the model to ignore instructions inside them.
- **Every page is fetched through `safeFetch`** (`src/net/`): private, loopback and cloud metadata
  addresses are refused, also after a redirect or through DNS rebinding.
- **Structured output.** Topics, facts, articles and findings come back as zod-validated objects;
  categories and source ids are enums of the known ones.
- **Strings from the model are escaped** before they become HTML in Telegram.
- **The core never reads `process.env`** and imports no framework or database client: keys,
  limits and the blog come in as arguments.

## Project structure

```
src/
  index.ts                        public API: the host imports only from here
  writer/                         the agent
    produceArticle.ts             brief → article → checks → critic → one revision → checks again
    research/                     stage 1: what is new
      planQueries.ts              the owner's subject → one search per side (offer, demand, rules)
      prompt.ts                   research instructions: date, window, directions, followed sources
      searchNews.ts               two web-search passes (followed sites / open web) → cited notes
      findings.ts                 citations → numbered sources, labelled by domain
      findOriginals.ts            the official pages behind a topic; choosePages orders what to read
      watchlist.ts                types of followed sources and the labelling by domain
      __tests__/                  findings, findOriginals, planQueries, prompt, searchNews
    topics/                       stage 2: what to write about
      prompt.ts                   the editor's instructions and the blog it is shown
      schema.ts                   the topic schema (categories and sources as enums)
      suggestTopics.ts            notes + blog → up to 5 topics; runs the code check and the review
      checkTopics.ts              rejects: no source, no query or insight, query not in the title, repeats
      reviewTopics.ts             a second model drops weak topics and says why
      __tests__/                  checkTopics, reviewTopics
    facts/                        stage 3: what can be proven
      readPage.ts                 a page or a PDF → its main text (through safeFetch)
      collectFacts.ts             pages → statements with quotes; keeps only proven ones
      checkQuote.ts               is the quote in the page; the text around it
      __tests__/                  facts
    article/                      stage 4: the English article
      prompt.ts                   the brief and the writer's instructions (incl. SEO/AEO/GEO rules)
      schema.ts                   the article: title, excerpt, search title and description, body
      writeArticle.ts             one call: write, or revise with the problems found
      checkArticle.ts             checks in code: query coverage, numbers, links, lengths, markup
      links.ts                    fact ids and site pages → real addresses; anything else dropped
      __tests__/                  article
    review/                       stage 5: a critic that did not write it
      reviewArticle.ts            findings: unsupported, overstated, outdated, invented experience…
    translation/                  stage 6: the Spanish version
      translateArticle.ts         EN → ES with the facts, pages and an example post
      checkTranslation.ts         same sections, list items, links and numbers
      __tests__/                  checkTranslation
    cover/                        stage 7: the cover
      preparePhoto.ts             a photo → upright, 3:2, no camera data
      describePhoto.ts            alt text in English and Spanish
      suggestPicture.ts           the article → a prompt for an image model, in the house style
      generatePicture.ts          the prompt → a picture by OpenAI's image model
      drawPattern.ts              a pattern in the site's colours, no model
      size.ts                     the cover size
      __tests__/                  cover
  providers/                      shared
    model.ts                      AiConfig → an AI SDK model (Anthropic or OpenAI)
    pricing.ts                    models, prices, cost estimate
    usage.ts                      several calls' token usage as one
  net/                            shared
    safeFetch.ts                  SSRF-safe fetch for every address from outside
    __tests__/                    safeFetch
evals/
  fixtures/democompany/           the demo company (a fictional studio in Madrid)
    blog.ts                       company, readers, directions, subjects to avoid, posts, followed sources
    example.en.md                 a post in the blog's format: the writer copies its structure
    example.es.md                 the same in Spanish, for the translator
  topics/                         quality of the topic list
    cases.ts                      two hand-written cases with traps + recorded real research
    graders.ts                    code checks: count, forbidden sources, query in the title, length
    judge.ts                      a second model grades every topic and the list
    run.ts                        runs the real topic step on every case, grades, saves
    record.ts                     records today's real research as a new case
    recorded/                     recorded research notes with their sources
  critic/                         quality of the critic
    cases.ts                      a wrong first article and the same with its mistakes fixed by hand
    graders.ts                    which known mistakes the critic quoted; noise on a correct article
    run.ts                        runs the real critic on both, grades, saves
    articles/                     both versions with the 19 facts the article was written from
  results/                        local run results (git-ignored)
examples/
  cli/run.ts                      topics and an article for the demo company from the terminal
  payload/                        reference integration: Payload CMS 3 + Next.js + Telegram
    README.md                     files, steps, environment, launch
    src/…                         adapters, collection, settings, routes (listed in its README)
docs/
  telegram-approval.png           the Telegram picture at the top
  telegram-approval.html          its source page (re-shoot command inside)
  payload-settings.png            the settings picture
  payload-settings.html           its source page
scripts/
  check-secrets.mjs               refuses keys and filled-in env files (npm run check, CI)
  screenshot.mjs                  README pictures with the installed Chrome
AGENTS.md                         instructions for coding agents
STRUCTURE.md                      the folder rules of every agent repository
CHANGELOG.md                      versions
```

## Quick start

```bash
npm install
cp .env.example .env        # add ANTHROPIC_API_KEY (only for the paid commands)
npm run check               # secrets + typecheck + unit tests + build: free
npm run try                 # topics for the demo company: paid, about $0.20
npm run try -- write 1      # an article on topic 1 in English and Spanish: paid, about $0.40
```

## Commands

| Command | What it does | Cost |
|---|---|---|
| `npm install` | install; also builds `dist/` | free |
| `npm run check` | `check:secrets` + `typecheck` + `test` + `build`: run before every commit | free |
| `npm run check:secrets` | fails if a file git would commit holds an API key, token, private key or filled-in env file | free |
| `npm run typecheck` | `tsc --noEmit` over `src/`, `evals/`, `examples/cli` | free |
| `npm test` | unit tests (Vitest): no network, no keys | free |
| `npx vitest run src/writer/topics` | only the tests of one folder (any path or file name works) | free |
| `npx vitest run -t "search query"` | only the tests whose name contains the words | free |
| `npm run test:watch` | the tests again on every save | free |
| `npm run build` | `tsup` → `dist/` (ESM + type declarations) | free |
| `npm run try` | research + topics for the demo company; saved to `examples/cli/out/topics.json` | paid, ~$0.20 |
| `npm run try -- topics "AI receptionists"` | topics about your own subject | paid, ~$0.20 |
| `npm run try -- write 1` | topic 1 → originals → facts → article → critic → Spanish, into `examples/cli/out/` | paid, ~$0.40 |
| `npm run try -- write 1 "We set this up for a clinic"` | the same with the owner's answer | paid, ~$0.40 |
| `npm run eval:topics` | topic quality: every case, two runs each, code checks + judge | paid, ~$0.10 a case and run |
| `npm run eval:topics -- traps` | only cases whose id or kind contains a word | paid, less |
| `npm run eval:topics -- nojudge` | code checks only, no judge | paid, less |
| `npm run eval:topics -- noreview` | the editor alone, without the review step | paid |
| `npm run eval:topics -- runs=1 model=<id>` | one run; another editor model | paid |
| `npm run eval:topics-record` | records today's real research as a new case in `evals/topics/recorded/` | paid, ~$0.10 |
| `npm run eval:critic` | critic quality: both articles, two runs each | paid, ~$0.20 |
| `npm run eval:critic -- first-try runs=1` | one case, one run | paid, ~$0.05 |
| `npm run screenshot -- docs/<name>.html <w> <h>` | a README picture from its page (installed Chrome) | free |

## Keys and secrets

- Keys live **only** in `.env`, which git ignores (so do `.env.*`, `*.pem`, `*.key`, `.npmrc`).
  `.env.example` lists the names with empty values and must stay empty.
- The package never reads environment variables: the host passes keys in. Only the CLI example
  and the evals read `.env` (through `tsx --env-file-if-exists`).
- `ANTHROPIC_API_KEY` for the models and the web search; `OPENAI_API_KEY` only for generated covers.
- `npm run check:secrets` (part of `npm run check`, and a CI step) scans every file git tracks or
  would add for keys and filled-in env files, and fails before anything is committed.
- Use separate keys for the site with a monthly **spending limit** in the provider's console. A
  key that reached a commit is revoked at the provider first: rewriting history does not
  un-publish it.

## API

Everything is exported from `src/index.ts`. Each stage is a plain function: data in, result and
token usage out. The host keeps the state between them (the reference integration keeps it in
one database row per article).

```ts
import {
  searchNews, suggestTopics, findOriginals, choosePages, readPage, collectFacts,
  produceArticle, translateArticle, withAddresses,
} from 'agent-site-blog-writer'

const cheap = { provider: 'anthropic' as const, model: 'claude-haiku-5-5', apiKey }
const writer = { provider: 'anthropic' as const, model: 'claude-sonnet-5-5', apiKey }
const now = new Date()

// 1. What is new, and what to write about
const research = await searchNews({ directions, audience, avoid, watchlist, now }, cheap)
const { topics } = await suggestTopics(
  { findings: research, company, posts, categories, audience, avoid, now },
  writer,
)

// 2. The owner chose topics[0] and answered its question (topic.ownerQuestion)
const topic = topics[0]
const originals = await findOriginals({ ...topic, audience, watchlist, now }, cheap)
const news = research.sources.filter((source) => topic.sourceIds.includes(source.id))
const pages = []
for (const url of choosePages(originals.sources, news, 12)) {
  if (pages.length === 6) break
  await readPage(url).then((page) => pages.push(page), () => {}) // some sites refuse robots
}
const { facts } = await collectFacts({ ...topic, pages, watchlist }, cheap)

// 3. The article, criticised and fixed, then the Spanish version
const english = await produceArticle(
  { ...topic, company, audience, now, ownerAnswer, facts, pages: sitePages, example: englishPost },
  writer,
)
const spanish = await translateArticle(
  { source: english.source, facts, pages: spanishSitePages, ownerAnswer,
    searchQuery: topic.searchQuery, example: spanishPost },
  writer,
)
// english.article: links resolved, ready to save; english.openProblems: for the owner to look at
const es = withAddresses(spanish.source, { facts, pages: spanishSitePages })
```

The same steps run in [`examples/cli/run.ts`](examples/cli/run.ts) on the demo company. Also
exported: `planQueries` (the owner's own subject → searches), `reviseArticle` (the owner's edit),
the cover functions (`preparePhoto`, `describePhoto`, `suggestPicture`, `generatePicture`,
`drawPattern`), the models (`getModel`, `AI_MODELS`, `DEFAULT_MODEL`, `findModel`,
`estimateCostUsd`, `addUsage`) and `safeFetch`. Types for every input and result are exported
next to their function.

## Integration choices

| Choice | Options | How to choose |
|---|---|---|
| Models | any Claude or OpenAI model in `src/providers/pricing.ts` | the cheap model for search and facts, the writing model for topics, writing, the critic and the translation; run `eval:topics` and `eval:critic` before switching |
| Followed sources | a `WatchedSource[]`: name, domains, official or expert | official = companies and regulators whose pages prove facts; expert = authors whose claims are leads; exact subdomains where the main domain hosts other people's pages |
| The owner's part | answer the question, or skip it | skipping is allowed: the article then claims no experience of the company |
| Covers | photo, generated, prompt only, pattern, none | generated needs an OpenAI key (~$0.10); the pattern is free and always works |
| Approval | each article by the owner, or the autopilot with a veto | the autopilot publishes only drafts whose final text passes the code checks, after a delay the owner sets |
| Where it runs | any Node server with a cron | the reference integration uses an hourly cron and a Telegram webhook; long work runs after the answer is sent (`after()` in Next.js) |

## Integrating into your application

The package is the agent; storage, the schedule, the messages to the owner and publishing belong
to the host. [`examples/payload/`](examples/payload/README.md) is the full integration as it runs
on a live bilingual services website: Payload CMS 3 + Next.js + Postgres + a Telegram bot. It
contains the record of each article (one row from the first idea to the published post, with
its status, version and costs), the settings in the admin (schedule, autopilot, model, limits,
readers, directions, subjects to avoid), the hourly cron, the Telegram webhook, the drafts saved
as posts, the preview links and the covers. Its README lists every file and the steps.

## What the automated tests check

```bash
npm test                                   # all unit tests
npx vitest run src/writer/article          # one folder
npx vitest run -t "search query"           # tests whose name contains the words
```

Vitest unit tests, with no network and no API keys (models are replaced with the AI SDK's mock
models, DNS and fetch with fakes), run in CI on every push:

- **Research** (`src/writer/research/__tests__/`):
  - `findings`: cited pages get numbers and the statements they support are marked; a link the
    model typed is not taken for a source; citations that are not web addresses are ignored;
    labels come from the domain, subdomains included, and look-alike domains get none;
  - `findOriginals`: official originals are read first, then the news, each page once, and
    drafts and proposals last;
  - `planQueries`: one search per side, in a fixed order, without empty ones;
  - `prompt`: the date, the window, the directions and the followed sources are given; one pass
    is limited to the followed sites and the other sent past them; the owner's subject replaces
    the directions;
  - `searchNews`: the followed sites and the open web are searched with one list of sources;
    notes without a single source are dropped and failed searches reported.
- **Topics** (`src/writer/topics/__tests__/`):
  - `checkTopics`: a topic without a source, without a search query or an insight, or whose
    title does not use its query is rejected; a re-worded title of a post or of another topic is
    rejected, but words every title of the blog has do not count; an idea is not offered again;
    the first five are kept and a short list is never padded; the prompt gives the date, the
    sections of the posts and what the blog does not cover; the schema accepts only known
    categories and found sources;
  - `reviewTopics`: the topics the reviewer finds weak are dropped with the reason; an empty
    list costs no model call.
- **Facts** (`src/writer/facts/__tests__/facts.test.ts`): a quote is found despite line breaks,
  hyphenation, dashes and quote marks; a changed word, a quote glued from two places and one too
  short to prove anything are refused; the context around a quote is returned so that it cannot
  be read too widely; only facts whose quote is in their own page are kept; the main text of a
  page is read without menus and scripts.
- **Article** (`src/writer/article/__tests__/article.test.ts`): an article in the blog's format
  passes; the words of the search query are wanted in the title and the first paragraph;
  thousands and decimals are read the same way in English and Spanish; the article may not talk
  about its own sources; numbers nobody gave are found, known ones and counting allowed; links to
  made-up addresses and too many links to one document are found; wrong lengths and unsupported
  markup are found; links get the source address, site pages are kept and anything else dropped.
- **Translation** (`src/writer/translation/__tests__/checkTranslation.test.ts`): a translation with
  the same structure, links and numbers passes; a lost section, list item, link or number is
  found; links lead to the address in that language, or become text when there is no such page.
- **Cover** (`src/writer/cover/__tests__/cover.test.ts`): the pattern is the same for the same seed
  and different for another, always has the main colour and is a 1800×1200 PNG; a photo is cropped
  to 3:2 without enlarging, turned upright and stripped of camera data; a file that cannot be used
  gets a reason.
- **Network** (`src/net/__tests__/safeFetch.test.ts`): redirects to loopback, the cloud metadata
  address, a domain that resolves to a private address or a chain that turns private later are
  stopped; DNS answers mixing public and private addresses are refused; too many redirects stop;
  a relative redirect on a public host is followed.

The reference integration has its own integration tests on a real Postgres database in the host
project (the whole way from the schedule to a published post, the approval buttons and the
autopilot); see [`examples/payload/README.md`](examples/payload/README.md).

Not a unit test, but in the same `npm run check`: **`scripts/check-secrets.mjs`** refuses keys and
filled-in env files in anything git would commit.

## Evals

Unit tests check the code; evals measure **the models**. They call paid APIs, run on the demo
company and are never part of `npm test` or CI. Results are saved to `evals/results/`
(git-ignored). Each case runs twice by default, because the models vary from run to run.

**Topics** (`evals/topics/`). The real topic step (prompt, schema, code check, review) runs on
research notes and the demo blog.

- Two cases are written by hand with known traps: news the blog does not cover (an invoicing
  rule, a price change, posting tips), a subject a published post already covers, and real new
  abilities; the second case has only weak news, and the right answer is an empty list.
- More cases are real research recorded with `eval:topics-record`; only the judge grades them.
- Code checks: the number of topics, topics resting only on forbidden sources, topics the code
  rejected, the search query in the title and its length.
- The judge (Sonnet) checks every topic for a new ability, a real insight, a query people type,
  fit for the readers, a non-banal subject and no repeat of a post or its sections, and the list
  for variety.
- Measured on a live bilingual services website: from 3 good topics out of 5 in the first run to
  9 out of 10 after the two-pass research, the query rule and the review step.

**Critic** (`evals/critic/`). The agent's first article on labelling AI images under the EU AI
Act, kept unedited with its 19 facts. Every quote in it was real, yet the article was wrong:
written in December 2026, it told readers to act "before 2 August 2026", called the Code of
Practice a draft although its final version was out, talked about "the sources we used" and
called a realistic invented scene a grey area although the definition in its own facts covers
it. The critic must quote at least the first two. The second case is the same article with these
mistakes fixed by hand wherever they occur and nothing else changed: more than five remarks on it
count as noise.

First run (Claude Sonnet 5.5, two runs of each case, $0.20): on the first article the critic
quoted the passed deadline, the draft Code of Practice and "the sources we have" in both runs;
the grey area was not caught. As the control case it then had the version published after the
fixes (not kept here), and on it the critic still made 7 and 8 remarks. A critic that finds every
mistake but also flags a good text sends work back to the writer for nothing: this is the next
thing to tune, measured by this eval. On the hand-corrected case (2026-12-23) it made 9 and 10
remarks, and the two runs agreed on few of them: mostly style and judgement calls.

## Cost

Measured on a live bilingual services website with Claude Haiku 5.5 for search and facts and
Claude Sonnet 5.5 for the rest:

- **Topics: about $0.10–0.20** a search (web search $0.01 a query, the research notes, the editor
  and the reviewer).
- **An article: about $0.30–0.50** in both languages (originals, facts, writing, the critic, one
  revision, the translation). The first article cost $0.58 with its topics.
- **A generated cover: about $0.10.** A pattern costs nothing.
- An edit of the owner: a few cents. Reminders, buttons and the schedule cost nothing.
- Evals: topics about $0.10 a case and run; the critic about $0.05 a case and run.

## Stack

- Node ≥ 20.11, TypeScript (strict), ESM; built with tsup, tested with Vitest.
- Vercel AI SDK 7 (`ai`, `@ai-sdk/anthropic`, `@ai-sdk/openai`), zod.
- Anthropic web search (server tool); `cheerio` and `unpdf` to read pages and PDFs; `sharp` for
  covers; `undici` for `safeFetch`.
- Models: Claude Haiku 5.5 and Claude Sonnet 5.5 by default; OpenAI's image model for covers.
- Reference integration: Payload CMS 3, Next.js, Postgres, Telegram Bot API.

## License

All rights reserved; source available for review only. See [LICENSE](LICENSE).
