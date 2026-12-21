# Payload CMS 3 + Next.js integration

<!-- One paragraph: what this integration adds around the agent (storage, routes, admin,
     limits, notifications), as it runs in production. Copy the folders into your project
     (paths relative to the project root, `@/` = `src/`). -->

Not compiled in this repository (it needs your Payload project and its generated
`payload-types.ts`); it imports the agent from `agent-name`.

## Files

<!-- Every file, one line each. The shared helpers below come from the template: keep them
     unless the agent does not need them. -->

```
examples/payload/
└── src/
    ├── ai/adapters/payload/<feature>/     ← the adapter: Payload ↔ agent-name (EDIT markers for site facts)
    ├── app/(payload)/api/<feature>/       routes
    ├── collections/                       what the agent stores
    ├── globals/<Feature>Settings.ts       on/off, model, budget, limits in the admin
    └── lib/
        ├── telegram.ts                    notices to the owner: one chat, IPv4, retries, never throws
        ├── clientIp.ts                    the visitor's IP behind the proxy; only an HMAC is stored
        └── geoip/                         IP → country from a local DB-IP Lite file (blocked countries)
```

## Steps

<!-- Install (packages, incl. `undici` for telegram.ts and `maxmind` for geoip/), register
     collections and globals in payload.config.ts, hooks, the two or three files to edit,
     the widget or page, migrations (Payload's defaultValue applies only to new documents:
     fill new fields of an existing global in the migration). -->

## Environment

Server only, never in the repository.

| Variable | Needed | What |
|---|---|---|
| `ANTHROPIC_API_KEY` | yes | the model (a separate key with a monthly spending limit) |
| `PAYLOAD_SECRET` | already set | also keys the IP hash |
| `CRON_SECRET` | if there is a cron route | its Bearer secret (`openssl rand -hex 32`) |
| `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID` | optional | owner notices; without them they go to the log |
| `NEXT_PUBLIC_SERVER_URL` | for notices | admin links in messages |
| `GEOIP_FILE` | optional | where the country database is kept (default `data/geoip/country.mmdb`) |

## Launch

<!-- Deploy (migrations run; the feature is off by default), first run by hand, the nightly
     cron with the secret in a header file:
       printf 'Authorization: Bearer %s\n' "<secret>" > ~/.<feature>-cron-header && chmod 600 ~/.<feature>-cron-header
       0 4 * * * curl -fsS -X POST -H @$HOME/.<feature>-cron-header https://example.com/api/cron/<feature> > /dev/null
     then the legal texts, then switch it on in the admin. -->

## Shared helpers: rules

**Telegram notices** (`lib/telegram.ts`). Setup: @BotFather → `/newbot` → token; write to the
bot, open `https://api.telegram.org/bot<token>/getUpdates`, copy `message.chat.id`; set
`TELEGRAM_BOT_TOKEN` and `TELEGRAM_CHAT_ID` on the server.

- Messages go only to the one chat in `TELEGRAM_CHAT_ID`; the site never reads incoming messages.
- Never throws, never blocks what triggered it; failures are only logged.
- Retries network errors and 429/5xx twice (1 s, 3 s); IPv4 only (shared hosts often have no
  working IPv6).
- The token is never logged (errors carry the status, never the URL).
- **No visitor content in messages** (questions, answers, form text): only what happened, the
  language, the country and an admin link. Error texts pass through an e-mail filter. HTML
  parse mode; inserted text is escaped.
- Repeated warnings (limits, budget) are sent once per period, held back in memory.

**Visitor IP** (`lib/clientIp.ts`): used for abuse limits only; stored as an HMAC keyed with
`PAYLOAD_SECRET`, never as is. State it in the privacy policy.

**Countries** (`lib/geoip/`): DB-IP's free IP to Country Lite (CC BY 4.0 — attribution, e.g. in
the privacy policy), downloaded to `data/geoip/` on first use, refreshed monthly by the cron.
The IP never leaves the server; an unknown country lets the visitor in. Keep `data/` out of git
and out of deploy syncs that delete unknown files (`rsync --exclude '/data/'`). The default
blocked list = regions the AI provider does not support and sanctioned ones; editable in the
admin.

**Budget and limits**: spend is summed from stored rows (each keeps its own cost), never kept in
a separate counter; past a limit or the budget the visitor gets a fixed reply without a model
call.
