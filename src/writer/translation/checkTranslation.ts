import { numbers } from '../article/checkArticle'
import { linkTargets } from '../article/links'
import type { Article } from '../article/schema'

// Has anything been lost or added? Compares what survives translation: headings, list items,
// links and numbers. Whether it reads well is for a person to judge.
export function checkTranslation(source: Article, translated: Article): string[] {
  const problems: string[] = []
  const compare = (what: string, count: (body: string) => number) => {
    const [before, after] = [count(source.body), count(translated.body)]
    if (before !== after) problems.push(`${what}: ${before} in English, ${after} in Spanish.`)
  }
  compare('## headings', (body) => (body.match(/^## /gm) ?? []).length)
  compare('### headings', (body) => (body.match(/^### /gm) ?? []).length)
  compare('List items', (body) => (body.match(/^\s*(?:[-*]|\d+\.) /gm) ?? []).length)

  const [links, translatedLinks] = [linkTargets(source.body), linkTargets(translated.body)]
  if ([...links].sort().join() !== [...translatedLinks].sort().join()) {
    problems.push(
      `Link targets must stay: ${links.join(', ')}; now: ${translatedLinks.join(', ')}.`,
    )
  }

  const kept = new Set(numbers(translated.body))
  for (const number of new Set(numbers(source.body))) {
    if (!kept.has(number)) problems.push(`The number ${number} is missing.`)
  }
  return problems
}
