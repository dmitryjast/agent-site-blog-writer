import { describe, expect, it } from 'vitest'
import { quoteContext, quoteIsInText } from '../checkQuote'
import { keepProven } from '../collectFacts'
import { htmlText, type PageText } from '../readPage'

const text = `The company remains respon-
sable for the data. An assistant should prepare the work, and a person
should approve it – always.`

describe('quoteIsInText', () => {
  it('forgives line breaks, hyphenation, dashes and quote marks', () => {
    expect(quoteIsInText('The company remains responsable for the data.', text)).toBe(true)
    expect(quoteIsInText('“a person should approve it — always”', text)).toBe(true)
  })

  it('refuses a changed word, a joined quote and one too short to prove anything', () => {
    expect(quoteIsInText('An assistant must prepare the work, and a person', text)).toBe(false)
    expect(quoteIsInText('The company remains responsable … should approve it', text)).toBe(false)
    expect(quoteIsInText('for the data', text)).toBe(false)
  })
})

describe('quoteContext', () => {
  it('returns the text around the quote, so that it cannot be read too widely', () => {
    expect(quoteContext('a person should approve it – always', text)).toContain(
      'An assistant should prepare the work',
    )
  })
})

describe('keepProven', () => {
  const page = (url: string): PageText => ({ url, title: 'Guide', text, truncated: false })

  it('keeps only facts whose quote is in their own page', () => {
    const { facts, rejected } = keepProven(
      [
        {
          page: page('https://agency.example/guide.pdf'),
          found: [
            { claim: 'Invented', quote: 'fines of up to five million euros apply' },
            { claim: 'Approval', quote: 'a person should approve it – always' },
          ],
        },
      ],
      [{ name: 'Agency', domains: ['agency.example'], kind: 'official' }],
    )
    expect(facts).toMatchObject([
      {
        id: 'f1',
        claim: 'Approval',
        quote: 'a person should approve it – always',
        url: 'https://agency.example/guide.pdf',
        source: 'Guide',
        kind: 'official',
      },
    ])
    expect(rejected.map((item) => item.claim)).toEqual(['Invented'])
  })
})

describe('htmlText', () => {
  it('reads the main text without menus and scripts, and does not glue blocks together', () => {
    const { title, text: body } = htmlText(
      '<title>Note</title><nav>Menu</nav><main><h1>Agents</h1><p>First.</p><p>Second<br>line.</p><script>x()</script></main>',
    )
    expect(title).toBe('Note')
    expect(body).toBe('Agents\nFirst.\nSecond\nline.')
  })
})
