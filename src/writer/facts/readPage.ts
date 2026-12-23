import * as cheerio from 'cheerio'
import { extractText, getDocumentProxy } from 'unpdf'
import { safeFetch, type SafeFetchResult } from '../../net/safeFetch'

/** A source as plain text: what the model reads and what its quotes are checked against */
export type PageText = {
  url: string
  title: string
  text: string
  /** The text was longer than the limit: "not in the page" is then not proof */
  truncated: boolean
}

export type ReadOptions = { userAgent?: string; maxChars?: number; timeoutMs?: number }

const MAX_BYTES = 15_000_000
// ≈ 70K tokens: a guide of about 80 pages, and still under the 100K where Haiku costs more
const MAX_CHARS = 250_000

// Downloads a web page or a PDF. The address comes from a search result, so it goes through
// safeFetch: private addresses and redirects into the internal network are refused.
export async function readPage(
  url: string,
  { userAgent = 'ArticleBot/0.1', maxChars = MAX_CHARS, timeoutMs = 30_000 }: ReadOptions = {},
): Promise<PageText> {
  const { response, finalUrl } = await safeFetch(url, {
    timeoutMs,
    headers: { 'user-agent': userAgent, accept: 'text/html,application/pdf' },
  })
  if (!response.ok) throw new Error(`${url} answered ${response.status}`)

  const type = response.headers.get('content-type') ?? ''
  const isPdf = type.includes('application/pdf')
  if (!isPdf && !type.includes('text/html')) throw new Error(`Cannot read ${type || 'this type'}`)

  const body = await readBytes(response, MAX_BYTES)
  const { title, text } = isPdf ? await pdfText(body) : htmlText(new TextDecoder().decode(body))
  if (!text) throw new Error(`No text found in ${url}`)

  return {
    url: finalUrl,
    title: title || fileName(finalUrl),
    text: text.slice(0, maxChars),
    truncated: text.length > maxChars,
  }
}

export function htmlText(html: string): { title: string; text: string } {
  const $ = cheerio.load(html)
  const title = $('title').first().text().trim()
  $('script, style, noscript, template, svg, nav, header, footer, form, iframe').remove()
  // Without a break after blocks the last word of one paragraph sticks to the next one
  $('br').replaceWith('\n')
  $('p, li, h1, h2, h3, h4, h5, h6, td, th, tr, div, blockquote').append('\n')
  const main = $('main, article').first()
  return { title, text: tidy((main.length > 0 ? main : $('body')).text()) }
}

// Many PDFs have no title: "guide.pdf (agency.example)" still says what it is
function fileName(url: string): string {
  const { hostname, pathname } = new URL(url)
  const name = pathname.split('/').pop()
  return name ? `${name} (${hostname})` : hostname
}

async function pdfText(data: Uint8Array): Promise<{ title: string; text: string }> {
  const pdf = await getDocumentProxy(data)
  const { text } = await extractText(pdf, { mergePages: false })
  const { info } = (await pdf.getMetadata()) as { info?: { Title?: unknown } }
  return { title: typeof info?.Title === 'string' ? info.Title : '', text: tidy(text.join('\n')) }
}

function tidy(text: string): string {
  return text
    .replace(/[^\S\n]+/g, ' ')
    .replace(/ ?\n[\s]*/g, '\n')
    .trim()
}

async function readBytes(
  response: SafeFetchResult['response'],
  maxBytes: number,
): Promise<Uint8Array> {
  const reader = response.body?.getReader()
  if (!reader) return new Uint8Array()
  const parts: Uint8Array[] = []
  let size = 0
  while (true) {
    const { done, value } = await reader.read()
    if (done) break
    size += value.length
    if (size > maxBytes) {
      await reader.cancel()
      throw new Error(`The file is larger than ${maxBytes / 1_000_000} MB`)
    }
    parts.push(value)
  }
  const bytes = new Uint8Array(size)
  let offset = 0
  for (const part of parts) {
    bytes.set(part, offset)
    offset += part.length
  }
  return bytes
}
