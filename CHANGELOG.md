# Changelog

Versions follow [semantic versioning](https://semver.org); each release is a git tag (`v1.0.0`).

## 1.0.0 — 2026-12-23

First public version, as it runs on a live bilingual services website.

- Research: two web-search passes (followed sites and the open web) with cited notes only;
  sources labelled official / expert / other by domain; the owner's own subject planned into
  searches.
- Topics: an editor model suggests up to five with a new ability, a search query and an
  insight; code rejects topics without a source, query or insight, with the query missing from
  the title, or repeating a post, an earlier idea or another topic; a reviewer model drops weak ones.
- Facts: the original pages are found and read (official first, drafts last); statements are
  kept only when their quote is in their page.
- Article: written in the blog's format for SEO, AEO and GEO; checked in code (query coverage,
  numbers, links, lengths, markup); a separate critic; one revision; links put in by code.
- Translation into Spanish of Spain, checked for the same sections, links and numbers.
- Covers: the owner's photo with alt texts, a picture by OpenAI's image model in one house style,
  a prompt for any generator, or a pattern in the site's colours.
- Reference integration for Payload CMS 3 + Next.js: approval in Telegram (Publish, Edit,
  Cover), schedule, spending limits, preview links, autopilot with a veto, integration tests.
- Demo data: DemoCompany, a fictional studio in Madrid. Evals: topics (two trap cases and
  recorded research, code checks and a judge) and the critic (a wrong first article and the
  same article with its mistakes fixed by hand).
