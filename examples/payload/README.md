# Payload CMS 3 + Next.js integration

The article agent as it runs on a live bilingual services website (Payload 3, Next.js App
Router, Postgres, next-intl), with the site-specific parts replaced by placeholders. The owner
works with it in a private Telegram chat; the drafts are ordinary posts of the site. Copy the
folders into your project (paths are relative to the project root, `@/` = `src/`), then follow
the steps below.

Not compiled in this repository (it needs your Payload project and its generated
`payload-types.ts`); it imports the agent from `agent-site-blog-writer`.

## Files

```
examples/payload/
├── src/
│   ├── ai/adapters/payload/
│   │   ├── budget.ts                          this month's spend on articles, summed from the records; add your other AI features
│   │   └── writer/                            ← the adapter: Payload + Telegram ↔ agent-site-blog-writer
│   │       ├── handleOwnerEvent.ts            every button, command, text and photo of the owner starts here
│   │       ├── runSchedule.ts                 one hourly wake-up: interrupted work, the autopilot's deadlines, the schedule
│   │       ├── schedule.ts                    days, every N weeks, hour (Spanish time) → is a slot due
│   │       ├── settings.ts                    reads AI → Article agent, with defaults; the autopilot settings
│   │       ├── sources.ts                     readers, directions, subjects to avoid, followed sources. EDIT: yours
│   │       ├── company.ts                     the company from its services and automations. EDIT: INTRO and collections
│   │       ├── collectBlog.ts                 every post (drafts too) with its sections, and the categories
│   │       ├── articleContext.ts              the writer's brief, the pages it may link, the example post. EDIT: sitePages
│   │       ├── articleRecord.ts               one writer-articles row: status changes in one SQL step, costs, stale work
│   │       ├── paidModel.ts                   a model only while the monthly budget and the article limit last
│   │       ├── saveDraft.ts                   the article → a draft post in both languages, signed by the company
│   │       ├── autopilot.ts                   the autopilot's hourly round: unanswered questions, drafts whose time has come
│   │       ├── proposal/                      first half: from an idea to a draft
│   │       │   ├── handleProposal.ts          topics, the question, the answer, other topics, own subject, autopilot choice
│   │       │   ├── findTopics.ts              research + topics, saved into the record; ideas of the last 90 days
│   │       │   ├── writeDraft.ts              originals → facts → EN → ES → draft; every finished part saved at once
│   │       │   └── messages.ts                the Telegram messages and buttons of this half
│   │       └── approval/                      second half: from a draft to the blog
│   │           ├── handleApproval.ts          Publish, Edit, Cover, Stop; the owner's remarks and photo
│   │           ├── sendDraft.ts               the draft message: links to both languages, notes, the autopilot's time
│   │           ├── publishDraft.ts            the post goes live, dated today; its addresses
│   │           ├── reviseDraft.ts             the owner's edit in both languages, keeping what was not asked
│   │           ├── changeCover.ts             photo, generated picture, prompt, pattern or none → the post's cover
│   │           ├── autopilotDraft.ts          cover, the clean-check gate, the delayed publish, Stop
│   │           └── messages.ts                the Telegram messages and buttons of this half; button data
│   ├── app/(payload)/api/
│   │   ├── cron/writer/route.ts               POST /api/cron/writer (Bearer CRON_SECRET), hourly; the work runs after the answer
│   │   └── telegram/route.ts                  POST /api/telegram: the bot's webhook, answers at once, works after
│   ├── collections/WriterArticles.ts          one row per article, from the first idea to the published post (read-only)
│   ├── globals/writerSettings.ts              AI → Article agent: schedule, autopilot, model, limit, readers, directions, avoid
│   └── lib/
│       ├── telegram.ts                        sends to the owner's chat only; retries; never throws
│       ├── telegramUpdates.ts                 incoming updates: secret header, the owner's private chat only; sets the webhook
│       ├── previewLink.ts                     signed 7-day links to a draft, nothing stored
│       └── site.ts                            the site's public address
└── tests/int/                                 integration tests on a real Postgres database (models, web and Telegram mocked)
    ├── writerProposal.int.spec.ts             schedule → topics → question → draft; limits; restarts; other topics
    ├── writerApproval.int.spec.ts             Publish, Edit, Cover; double presses; old buttons; changes made by hand
    └── writerAutopilot.int.spec.ts            autopilot: first topic, deadlines, clean gate, Stop, turned off meanwhile
```

## What the host needs

- Collections `posts` (drafts on; localized `title`, `slug`, `excerpt`, `metaTitle`,
  `metaDescription` and Lexical `content`; `category`, `author`, `cover` relations), `categories`, `authors` (one with
  `type: 'organization'`: the company signs the agent's drafts), `media`, and `services` /
  `automations` for `company.ts` (or describe the company there in your own way).
- A global `settings` with a group `ai` holding `monthlyBudgetUsd` and the `writerSettings` group.
- A preview page at `/[locale]/preview/[token]` that reads `readPreviewToken(token)` and renders
  the draft post in the site's design (`noindex`, `no-referrer`, never cached).
- A Telegram bot (BotFather) and the owner's chat id.

## Steps

1. **Install**: `npm install agent-site-blog-writer ai @ai-sdk/anthropic sharp`
   (`@ai-sdk/openai` too for generated covers).
2. **Register** in `payload.config.ts`: `collections: [..., WriterArticles]`; add
   `writerSettings` to the `ai` group of the settings global.
3. **Edit the marked files**: `sources.ts` (readers, directions, subjects to avoid, followed
   sources), `company.ts` (`INTRO` and the collections that describe the company) and
   `sitePages` in `articleContext.ts` (the pages that sell or explain the work).
4. **Migration**: `npx payload migrate:create writer` → review → `npx payload migrate`. The model
   select is a Postgres enum: a model added later needs a migration too.
5. **Environment** (server only, never in the repository):

   | Variable | Needed | What |
   |---|---|---|
   | `ANTHROPIC_API_KEY` | yes | the models and the web search (a separate key with a monthly limit) |
   | `OPENAI_API_KEY` | for generated covers | the image model |
   | `PAYLOAD_SECRET` | already set | also signs the preview links and the webhook secret |
   | `CRON_SECRET` | yes | the Bearer secret of the cron route (`openssl rand -hex 32`) |
   | `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID` | yes | the bot and the owner's private chat |
   | `NEXT_PUBLIC_SITE_URL` | yes | links in Telegram and the published addresses |
   | `TELEGRAM_TEST_BOT_TOKEN` | local only | a second bot for development: every message goes there. Never on the server |

## Launch

1. Deploy (the migration runs). The agent is **off** by default.
2. **Hourly cron**: keep the header in a file only your user can read, so the secret is not in
   the crontab or the process list:
   ```bash
   printf 'Authorization: Bearer %s\n' "<secret>" > ~/.writer-cron-header && chmod 600 ~/.writer-cron-header
   # crontab:
   0 * * * * curl -fsS -X POST -H @$HOME/.writer-cron-header https://example.com/api/cron/writer > /dev/null
   ```
   The first call sets the Telegram webhook; after that `/topics` in the bot works at any time.
3. In **AI → Article agent** set the days, the hour, the limit for articles and, if wanted, the
   autopilot. Send `/topics` to the bot to try it at once.

## Integration tests

They run in the host project on its test database (`DATABASE_URL` of a separate database in
`test.env`), with the models, the web and Telegram replaced by mocks, so they cost nothing:

```bash
npx vitest run --config ./vitest.config.mts --project int tests/int/writer        # all three files
npx vitest run --config ./vitest.config.mts --project int tests/int/writerAutopilot.int.spec.ts
npx vitest run --config ./vitest.config.mts --project int tests/int/writer -t "Stop"  # by name
```

They check, among others: topics are sent once for each scheduled time even when cron calls
twice at once; a reminder instead of a paid search when nobody chose; the question, the answer
and both languages reach the draft; a second press or a repeated answer pays nothing twice;
work goes on after an error without paying again; a topic the sources cannot carry is refused;
the limit stops before any paid call; Publish, Edit and Cover work once per version; a post
changed by hand is not overwritten; the autopilot takes the first topic, writes after the
deadline, publishes only a clean draft after its delay, stops on any press and when turned off.
