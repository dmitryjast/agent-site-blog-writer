# Starting a new agent from this template

This file is for the template only: delete it in the new repository.

1. **Copy** without installed or built files:
   ```bash
   cd ~/Documents/Projects/Resources/agents
   rsync -a --exclude node_modules --exclude dist agent-template/ agent-<task>/
   ```
2. **Name it.** Replace the template's `README.md` with the agent's: `mv README.agent.md README.md`.
   Replace `agent-name` everywhere (`grep -rn "agent-name" .`), the description in
   `package.json`, and the `<…>` placeholders and `<!-- -->` notes in `README.md` and `AGENTS.md`.
3. **Shape the folders** by [STRUCTURE.md](STRUCTURE.md): rename `src/feature/` to the agent's
   job and `part/` to its first stage; add a folder per stage as it appears.
4. **Drop what is not used**: `src/net/` if the agent never fetches an address from outside
   (and `undici` from `package.json`); `@ai-sdk/openai` if only Anthropic models are used;
   the helpers in `examples/payload/src/lib/` the integration does not need.
5. **Make the demo company** in `evals/fixtures/<demo>/` (STRUCTURE.md, rule 10): a fictional
   business with `.example` addresses, enough data for the CLI and the evals. Never a real
   client or the site the agent was first built for.
6. **Git**: `git init -b main`, then set the author to the GitHub noreply address
   (`git config user.email <id>+<login>@users.noreply.github.com`) before the first commit.
7. **Check**: `npm install && npm run check`.
8. **Screenshot** (when the agent has a visible result): STRUCTURE.md, "Screenshots" — a static
   page in `docs/`, real output from `npm run try` (paid: with approval), `npm run screenshot`.
9. **Before publishing**:
   - README sections filled: every file in the tree, the Commands table with costs, tests,
     integration choices, the example's README (Files, Steps, Environment, Launch);
   - `LICENSE` unchanged; `package.json` `version` 1.0.0 and a dated `CHANGELOG.md` entry;
   - `npm run check` passes (it starts with `check:secrets`);
   - no personal email, phone, real company or client names anywhere — grep for your own
     names too: `git ls-files -co --exclude-standard | xargs grep -niE "@gmail|password|sk-ant|<your company>|<first client>"`;
   - commits by the noreply address (`git log --format='%an <%ae>' | sort -u`);
   - after the push: tag `v1.0.0`, topics `ai-agent`, `llm`, `typescript` (+ the technique).

Keeping the template current: when a rule changes in a real agent, update the template's
`STRUCTURE.md` / `AGENTS.md` too, and the shared code (`providers/`, `net/`) when it is fixed.
