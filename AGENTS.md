# AGENTS.md

Instructions for AI coding agents working in this repository. Humans: see [README.md](README.md).

## Project

`agent-site-blog-writer` is a TypeScript library: an AI agent that keeps a company blog: it
finds new topics in the news, proves every fact with a quote, writes in English and Spanish for
search and AI assistants, and leaves the decision to publish to the owner. It is a library,
not a service: no HTTP server, no database, no queue. Those live in the host application
(see `examples/`).

## Commands

```bash
npm install          # also builds dist/ (prepare)
npm run typecheck    # tsc --noEmit
npm test             # unit tests (Vitest): no network, no API keys
npm run build        # tsup → dist/ (ESM + .d.ts)
npm run check:secrets  # refuses keys and filled-in env files in anything git would commit
npm run check        # check:secrets + the three above: run before every commit

npx vitest run src/writer/topics             # tests of one folder; -t "<words>" by test name
npm run try                                  # research + topics for the demo company — PAID, ~$0.20
npm run try -- write <n> ["answer"]          # an article on topic n, EN + ES — PAID, ~$0.40
npm run eval:topics / eval:critic            # evals — PAID, needs .env
npm run eval:topics-record                   # record today's research as a case — PAID, ~$0.10
npm run screenshot -- docs/<name>.html <w> <h>  # README picture from its page — free
```

**Never run `npm run try` or a paid `eval:*` without the user's explicit approval**: they call
paid APIs. State the expected cost first. The README's "Commands" table lists every command
with its cost: keep it in sync.

## Layout

The rules are in [STRUCTURE.md](STRUCTURE.md): folders by stage of the job from the first file,
shared `providers/` and `net/`, one public entry `src/index.ts`, tests next to the part they check.

```
src/
  index.ts            public API
  writer/             the agent; one folder per stage: research → topics → facts → article →
                      review → translation → cover; produceArticle.ts ties the article stages
  providers/          model factory (AI SDK providers) and the pricing table
  net/                safeFetch: SSRF-safe HTTP for every URL that comes from outside
  **/__tests__/       unit tests next to the code they cover
evals/
  fixtures/democompany/  the fictional demo company: the only business data in the repository
  topics/, critic/    cases, graders, judge, run (not part of the package)
examples/cli/         run the agent once on the demo data
examples/<host>/      reference integration; excluded from tsc
docs/                 README pictures + their source pages
scripts/              check-secrets.mjs, screenshot.mjs
```

## Architecture rules

- **The core never reads `process.env`** and imports no framework (no Next, no Payload, no
  database client). Keys, limits and settings are passed in by the caller; storage is an
  interface the host implements.
- Facts are collected by code, judgements by the model. Numbers the model needs (lengths,
  counts, dates, the current time) are computed in code and passed in; never ask the model to count.
- The model writes text only. Links, URLs, prices from data, dates and markup are added or
  checked by code (e.g. drop any link the model invented).
- Public API changes go through `src/index.ts`, with README updated.

## Security invariants (do not weaken; add tests when touching them)

- Every outgoing request to an address from outside goes through `safeFetch` (`src/net/`).
  Do not call `fetch` directly on such URLs.
- Tools are bound to their context. Where the model chooses a target, it picks from a list
  (`z.enum`), never a free string.
- User input, fetched pages and tool results are untrusted data: they are wrapped in tags and
  the prompt tells the model to ignore instructions found there.
- Every string written by the model is escaped before it becomes HTML.
- Prompts are cached where the provider supports it; nothing secret goes into a prompt.

## Agent-specific rules

- A rule, date or number in an article needs a fact; a fact needs a quote the code found in
  its page (`facts/checkQuote.ts`). Never relax that check to get more facts.
- The writer links to facts by id and to site pages by path; addresses are put in by code
  (`article/links.ts`). Never let the model type an address.
- Experience of the company comes only from the owner's answer. Without one, no "we did".
- The date is passed in (`now`), never read inside the core: deadlines are judged against it.
- Source labels (official / expert / other) come from domains, never from the model.
- Code checks that find a problem send it back to the writer once; what remains goes to the
  owner as a note. A new check goes into `checkArticle.ts` / `checkTopics.ts` /
  `checkTranslation.ts` with a test, not into a prompt alone.
- The demo blog in `evals/fixtures/democompany/` is the only blog in the repository.

## Tests and evals

- Unit tests must not touch the network: mock models with `ai/test`, replace `undici` /
  `node:dns` with `vi.mock`, use fixtures. Pattern: `src/net/__tests__/safeFetch.test.ts`.
- When adding a protection, break it on purpose once and check that a test fails.
- Every test file is listed in the README section "What the automated tests check", in plain words.
- Prompt, schema or model changes: run the evals before and after (with approval) and report
  both scores. Change one thing at a time.
- A failing eval check is not automatically a model error: read the saved result first.
- Free eval code (`regrade.ts`, `report.ts`) never imports `run.ts`: loading it calls the model.
- Fixtures contain public data only. Never add a client's data.

## Style

- TypeScript strict, ESM, 2-space indent, single quotes, no semicolons.
- Comments and docs in English. Comments explain *why*, not what the code does.
- No personal contact data, client names or secrets anywhere in the repository (including
  fixtures, examples, screenshots and commit messages). Commits use the GitHub noreply email.
- No real company: demos, tests, evals and screenshots use the fictional demo company
  (`evals/fixtures/<demo>/`, `.example` domains); numbers from a live deployment are quoted
  without naming it (STRUCTURE.md, rule 10).
- Keys only in the git-ignored `.env`; `.env.example` stays empty; `npm run check:secrets`
  must pass before every commit.
- README screenshots follow STRUCTURE.md, "Screenshots": a static page with a demo colour
  scheme, real unedited output, a caption with model, time and cost, the source page committed.
- Commit messages: short, plain language, what changed for the user of the agent.
- Keep `README.md`, `CHANGELOG.md` and this file in sync with behaviour changes.

## Releases

Semantic versioning with git tags (`v1.2.0`). Hosts install a tag, not a branch:
update `version` in `package.json`, add a `CHANGELOG.md` entry, tag, push the tag.
