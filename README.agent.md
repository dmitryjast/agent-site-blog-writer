# agent-name

<!-- One paragraph: what the agent does, for whom, and the result it gives. -->

TypeScript · Vercel AI SDK 7 · <key techniques: tool calling, structured output, RAG…> · Vitest · evals

> **License:** source available for review only. Using, copying or modifying the code
> requires written permission — see [License](#license).

---

## Contents

- [What it does](#what-it-does)
- [How it works](#how-it-works)
- [Validation and safety](#validation-and-safety)
- [Project structure](#project-structure)
- [Quick start](#quick-start)
- [Commands](#commands)
- [Keys and secrets](#keys-and-secrets)
- [API](#api)
- [Integration choices](#integration-choices)
- [Integrating into your application](#integrating-into-your-application)
- [Before you switch it on: legal checklist](#before-you-switch-it-on-legal-checklist)
- [What the automated tests check](#what-the-automated-tests-check)
- [Evals](#evals)
- [Cost](#cost)
- [Stack](#stack)
- [License](#license)

## What it does

<!-- A screenshot first, when the agent has a visible result (STRUCTURE.md, "Screenshots"):
![What it shows, in words](docs/<name>.png)

<sub>What it shows, on the <Demo> demo. Real, unedited output of `npm run try` (<model>, <time>,
<cost>).</sub>
-->

<!-- The input, the output, an example on the demo data; what it will not do, by design. -->

## How it works

<!-- The stages of the job, in the order of the folders under src/<feature>/. A small diagram helps. -->

## Validation and safety

<!-- What the code checks instead of trusting the model: schemas, links, escaping, SSRF, limits.
     A table "Risk | What the code does" reads well. -->

## Project structure

Rules: [STRUCTURE.md](STRUCTURE.md).

<!-- Every file, one line each: src, evals, examples, docs, scripts. Keep it in sync. -->

```
agent-name/
├── src/
│   ├── index.ts                    public API: the host imports only from here
│   ├── feature/                    ← the agent
│   │   ├── part/                   one line per file
│   │   │   └── __tests__/          unit tests
│   │   └── __tests__/              tests that cross parts
│   ├── providers/                  ← models
│   │   ├── model.ts                model client by provider and key
│   │   └── pricing.ts              model list, prices, cost estimate
│   └── net/                        ← network
│       ├── safeFetch.ts            safe requests (SSRF protection)
│       └── __tests__/              unit tests
├── evals/                          ← quality of the model's work (paid runs)
│   ├── fixtures/<demo>/            demo data: a fictional company (see below)
│   ├── <kind>/                     cases, graders, judge, report, run, regrade
│   └── results/                    local run results (git-ignored)
├── examples/
│   ├── cli/run.ts                  run the agent once on the demo data
│   └── <host>/                     reference integration (its own README)
├── docs/                           README picture and its source page
├── scripts/
│   ├── check-secrets.mjs           refuses keys and filled-in env files (npm run check, CI)
│   └── screenshot.mjs              README screenshots with the installed Chrome
├── .env.example                    the keys the paid commands read (copy to .env)
├── AGENTS.md                       instructions for AI coding agents
├── STRUCTURE.md                    the folder rules
└── CHANGELOG.md
```

**Demo data (`evals/fixtures/<demo>/`).** <!-- What the fictional company is, what its data
contains, and that the CLI, the evals and the screenshot use it. -->

## Quick start

```bash
npm install
cp .env.example .env     # add ANTHROPIC_API_KEY (only for the paid commands)
npm run check            # secrets + typecheck + unit tests + build — free
npm run try -- <input>   # one real run on the demo data — paid, <cost>
```

## Commands

| Command | What it does | Cost |
|---|---|---|
| `npm install` | install; also builds `dist/` | free |
| `npm run check` | `check:secrets` + `typecheck` + `test` + `build`: run before every commit | free |
| `npm run check:secrets` | fails if a file git would commit holds an API key, token, private key or filled-in env file | free |
| `npm run typecheck` | `tsc --noEmit` | free |
| `npm test` | unit tests (Vitest): no network, no keys, no database | free |
| `npm run test:watch` | the same, re-run on save | free |
| `npm run build` | `tsup` → `dist/` (ESM + type declarations) | free |
| `npm run try -- <input>` | one real run on the demo data | paid, <cost> |
| `npm run eval:<kind>` | <!-- what it measures; options --> | paid, <cost> |
| `npm run eval:regrade -- evals/results/<file>` | re-check saved results with the current graders | free |
| `npm run screenshot -- docs/<name>.html <w> <h>` | re-shoot the README picture from its page | free |

## Keys and secrets

- Keys live **only** in `.env`, which git ignores (so do `.env.*`, `*.pem`, `*.key`, `.npmrc`).
  `.env.example` lists the names with empty values and must stay empty.
- The package never reads environment variables: the host passes keys in. Only the CLI example
  and the evals read `.env`.
- `npm run check:secrets` (part of `npm run check`, and a CI step) scans every file git tracks or
  would add for API keys, tokens, private keys, database URLs with a password and filled-in env
  files, and fails before anything is committed.
- Use a separate API key with a monthly **spending limit** in the provider's console. If a key
  ever reaches a commit, revoke it at the provider first — rewriting the git history does not
  un-publish it.

## API

<!-- The exports of src/index.ts with a short example each, and a table: export | kind | purpose. -->

## Integration choices

<!-- Every stage that can be done more than one way: the options, measured results, memory,
     cost, and which to pick when. Numbers from a live deployment are quoted without naming it
     ("measured on a live bilingual services website"). Include the environment variables that
     switch between them. -->

| Option | When to choose | Measured | Cost / resources |
|---|---|---|---|
| | | | |

## Integrating into your application

<!-- What the host implements (storage interfaces, keys, triggers), which AI SDK package does
     what, and a summary of examples/<host>/ with a link to its README (Files, Steps,
     Environment, Launch). Owner notifications (e.g. Telegram), limits, budget and blocking
     belong here when the example has them, with their rules. -->

## Before you switch it on: legal checklist

<!-- Not legal advice. For a public-facing agent: AI disclosure, a way to reach a person, Terms
     section, Privacy policy items (what is stored, basis, retention, recipients, rights), a
     legitimate interest assessment, the provider's data processing terms, a spending limit.
     Delete the section for an internal tool. -->

## What the automated tests check

```bash
npm test
```

Vitest unit tests, with no network, no API keys and no database, run in CI on every push:

- **SSRF** (`src/net/__tests__/safeFetch.test.ts`): DNS and `fetch` are replaced; hosts that are
  not listed go to the **real** fetch with the real agent, so the real DNS check refuses them
  before any connection is made. Redirects to `127.0.0.1`, `169.254.169.254` and to a domain
  resolving to `10.0.0.5`; a private address on a later hop; a mixed public/private DNS answer
  (rebinding); redirect loops; encoded IPs; ports, schemes, credentials.
<!-- One bullet per test file of the agent: what it protects, in plain words. -->

Not a unit test, but in the same `npm run check`: **`scripts/check-secrets.mjs`** refuses keys
and filled-in env files in anything git would commit.

Each protection was broken on purpose once, to confirm that its tests fail.

## Evals

Unit tests check the code; evals measure **the model** — how often the result is right.

<!-- Per kind: cases (a table of kinds and what the agent must do), code graders, the judge,
     the latest scores on the demo, how to run and regrade; a real bug the evals caught. -->

## Cost

<!-- Tokens and dollars per run on the default model; what the prompt cache saves; what is free. -->

## Stack

<!-- Runtime, libraries, models. -->

## License

All rights reserved; source available for review only. See [LICENSE](LICENSE).
