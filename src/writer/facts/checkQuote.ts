// Is the quote really in the page? Only typography is forgiven (line breaks, hyphenation of
// PDFs, kinds of quotes and dashes, letter case), never words.

const MIN_WORDS = 5 // shorter "quotes" match almost any long text
const CONTEXT_CHARS = 500

export function quoteIsInText(quote: string, text: string): boolean {
  return quoteContext(quote, text) !== null
}

/**
 * The quote with the text around it, or null when it is not there. A true quote can still be
 * read too widely ("such a configuration" of what?), so whoever uses it sees what it is about.
 */
export function quoteContext(quote: string, text: string): string | null {
  const wanted = plain(quote).replace(/[.,;:…]+$/, '')
  if (wanted.split(' ').length < MIN_WORDS) return null
  const page = plain(text)
  const at = page.toLowerCase().indexOf(wanted.toLowerCase())
  if (at < 0) return null
  const start = Math.max(0, at - CONTEXT_CHARS)
  const end = Math.min(page.length, at + wanted.length + CONTEXT_CHARS)
  return `${start > 0 ? '…' : ''}${page.slice(start, end)}${end < page.length ? '…' : ''}`
}

function plain(text: string): string {
  return text
    .normalize('NFKC')
    .replace(/­/g, '') // soft hyphen
    .replace(/(\p{L})-\s*\n\s*(\p{Ll})/gu, '$1$2') // "respon-\nsable"
    .replace(/[«»“”„"'‘’]/g, '')
    .replace(/[‐‑–—]/g, '-')
    .replace(/\s+/g, ' ')
    .trim()
}
