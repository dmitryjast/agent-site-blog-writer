// Whose word counts for what. The host passes the list; the code labels every cited page by
// its domain, so the model does not decide by itself that a page is an original source.

export type WatchedSource = {
  name: string
  domains: string[]
  /**
   * official: the regulator or the company itself. The original source of what it announced
   * or decided; its claims about its own results are still only claims.
   * expert: a known author or specialist publication. A lead and an opinion; the facts need the original source.
   */
  kind: 'official' | 'expert'
}

export type SourceKind = WatchedSource['kind'] | 'other'

/** Matches the domain and its subdomains: docs.vendor.example, but not fakevendor.example */
export function sourceKind(url: string, watchlist: WatchedSource[]): SourceKind {
  const host = new URL(url).hostname
  const found = watchlist.find((source) =>
    source.domains.some((domain) => host === domain || host.endsWith(`.${domain}`)),
  )
  return found?.kind ?? 'other'
}
