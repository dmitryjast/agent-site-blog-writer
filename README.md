# agent-template

Starter template for TypeScript AI agents. Every agent in this account starts here, so they share
one layout, one set of rules and the same tested building blocks.

TypeScript · Vercel AI SDK 7 · Vitest · tsup · GitHub Actions

> **License:** source available for review only. Using, copying or modifying the code
> requires written permission — see [License](#license).

---

## What is inside

- **Folder rules** — [STRUCTURE.md](STRUCTURE.md): folders by stage of the agent's job from the
  first file, shared code next to the features, one public entry, core separate from the host
  application, tests next to the code they check.
- **Rules for coding agents** — [AGENTS.md](AGENTS.md) (any tool) and [CLAUDE.md](CLAUDE.md)
  (Claude Code, imports both rule files): commands, architecture, security invariants, tests
  and evals, style, releases; paid commands only with approval.
- **Working shared code, with tests**
  - `src/providers/` — a model client for Anthropic or OpenAI through the Vercel AI SDK, the model
    list with prices, and a cost estimate per run.
  - `src/net/` — `safeFetch`, SSRF protection for every address that comes from outside.
  - `examples/payload/src/lib/` — host helpers every public agent needs: Telegram notices for
    the owner (one chat, IPv4, retries, never throws, no visitor content), the visitor's IP as
    an HMAC, IP → country from a local DB-IP Lite file for blocked countries.
- **Keys never reach git** — `npm run check:secrets` (first step of `npm run check` and of CI)
  refuses API keys, tokens, private keys, database URLs with a password and filled-in env files.
- **A demo company instead of real data** — every agent runs, is measured and is shown on a
  fictional business in `evals/fixtures/<demo>/`; no real company appears in a repository.
- **README screenshots** — rules in [STRUCTURE.md](STRUCTURE.md#screenshots) and
  `npm run screenshot`: a static page with a demo colour scheme, real unedited output, the
  source page committed next to the picture.
- **A README skeleton** for the new agent — [README.agent.md](README.agent.md), with the sections
  every agent documents: a screenshot, how it works, validation and safety, every file in the
  tree, every command with its cost, keys and secrets, integration choices, a legal checklist,
  what the automated tests check, evals, cost; and one for the host example
  (`examples/payload/README.md`: Files, Steps, Environment, Launch, the helpers' rules).
- **Tooling** — strict TypeScript, Vitest, tsup (ESM + types), CI on every push, a view-only
  license, `.gitignore` and `.env.example` that keep keys out of git.

## Layout

```
agent-template/
├── STRUCTURE.md            folder rules
├── AGENTS.md / CLAUDE.md   rules for coding agents
├── TEMPLATE.md             how to start a new agent from this template
├── README.agent.md         README skeleton for the new agent
├── src/
│   ├── index.ts            public API
│   ├── feature/part/       renamed to the agent's job and its first stage
│   ├── providers/          models and prices
│   └── net/                SSRF-safe fetch (+ tests)
├── evals/fixtures/         the demo company's data (fictional)
├── examples/
│   ├── cli/                run the agent once on the demo data
│   └── payload/            README skeleton + shared host helpers (telegram, clientIp, geoip)
└── scripts/
    ├── check-secrets.mjs   refuses keys in anything git would commit
    └── screenshot.mjs      README pictures with the installed Chrome
```

## Start a new agent

Follow [TEMPLATE.md](TEMPLATE.md): copy, name, shape the folders, drop what is not used, check,
publish.

```bash
npm install
npm run check    # secrets + typecheck + unit tests + build, no network and no API keys
```

## What the automated tests check

- **SSRF** (`src/net/__tests__/safeFetch.test.ts`): DNS and `fetch` are replaced; hosts that are
  not listed go to the **real** fetch with the real agent, so the real DNS check refuses them
  before any connection is made. Redirects to `127.0.0.1`, `169.254.169.254` and to a domain
  resolving to `10.0.0.5`; a private address on a later hop; a mixed public/private DNS answer
  (rebinding); redirect loops; encoded IPs; ports, schemes, credentials.

Not a unit test, but in the same `npm run check`: `scripts/check-secrets.mjs` (checked once with
a fake key).

Each protection was broken on purpose once, to confirm that its tests fail.

## Agents built from it

- [agent-site-audit](https://github.com/dmitryjast/agent-site-audit) — audits a small-business website and writes a
  plain-language report.
- [agent-site-chat](https://github.com/dmitryjast/agent-site-chat) — a chat assistant that answers
  a company website's visitors only from the site's content, with links and no commitments.

## License

All rights reserved; source available for review only. See [LICENSE](LICENSE).
