import type { Fact } from '../facts/collectFacts'

/** A page of the site the article may link to */
export type SitePage = {
  /** The English path: the target in every language version of the text */
  path: string
  title: string
  /** The address in this language; null = the page does not exist in it. Default: the path */
  address?: string | null
}

// The writer never types an address. It links to a fact by id, [the guide](f3), or to a page
// from the list, [our page](/automation); the code puts in the real addresses.
const LINK = /\[([^\]]+)\]\(([^)\s]+)\)/g

export function linkTargets(body: string): string[] {
  return [...body.matchAll(LINK)].map((match) => match[2])
}

export function unknownLinks(body: string, facts: Fact[], pages: SitePage[]): string[] {
  const known = new Set([...facts.map((fact) => fact.id), ...pages.map((page) => page.path)])
  return linkTargets(body).filter((target) => !known.has(target))
}

/** Fact ids become the addresses of their sources; a link to anything unknown becomes text */
export function resolveLinks(body: string, facts: Fact[], pages: SitePage[]): string {
  const urls = new Map([
    ...facts.map((fact) => [fact.id, fact.url] as const),
    ...pages.map(
      (page) => [page.path, page.address === undefined ? page.path : page.address] as const,
    ),
  ])
  return body.replace(LINK, (_, text: string, target: string) => {
    const url = urls.get(target)
    return url ? `[${text}](${url})` : text
  })
}
