import { describe, expect, it } from 'vitest'
import type { Fact } from '../../facts/collectFacts'
import { checkArticle } from '../checkArticle'
import { resolveLinks } from '../links'
import type { Article } from '../schema'

const fact: Fact = {
  id: 'f1',
  claim: 'The guide was published on 27 October 2026.',
  quote: '(27 de octubre de 2026)',
  context: '…',
  url: 'https://agency.example/guide.pdf',
  source: 'Guide',
  kind: 'official',
}
const input = {
  facts: [fact],
  ownerAnswer: 'We use 15 roles.',
  pages: [{ path: '/work', title: 'Work' }],
}

const article = (changes: Partial<Article> = {}): Article => ({
  title: 'Which permissions an assistant needs',
  excerpt: 'e'.repeat(150),
  metaTitle: 'Permissions for an AI assistant',
  metaDescription: 'm'.repeat(150),
  body: `**Answer.** See [the guide](f1).\n\n## One?\n\n${'word '.repeat(700)}\n\n## Two?\n\nText.\n\n## FAQ\n\n### Q?\n\nA.`,
  ...changes,
})
const withText = (text: string) => article({ body: article().body.replace('Text.', text) })

describe('checkArticle', () => {
  it('accepts an article in the format of the blog', () => {
    expect(checkArticle(article(), input)).toEqual([])
  })

  it('wants the words of the search query in the title and the first paragraph', () => {
    const query = { ...input, searchQuery: 'AI assistant permissions for CRM' }
    // "permissions" and "assistant" count in other forms too
    const answered = article({
      body: article().body.replace('**Answer.**', '**An assistant needs fewer permissions.**'),
    })
    expect(
      checkArticle(answered, { ...query, searchQuery: 'which permission assistants need' }),
    ).toEqual([])
    // Two of four words is not enough for the title either
    expect(checkArticle(article(), query)).toEqual([
      'The title does not use the words of the search query "AI assistant permissions for CRM".',
      'The first paragraph does not use the words of the search query "AI assistant permissions for CRM".',
    ])
    expect(
      checkArticle(article({ title: 'Something else entirely here' }), {
        ...input,
        searchQuery: 'assistant permissions',
      })[0],
    ).toContain('The title')
  })

  it('reads thousands and decimals the same way in English and Spanish', () => {
    const source = { ...input, ownerAnswer: 'More than 10,000 updates, 90.5% and 3,5 hours.' }
    expect(checkArticle(withText('Más de 10.000 cambios, 90,5 % y 3.5 horas.'), source)).toEqual([])
    expect(checkArticle(withText('Más de 20.000 cambios.'), source)).toEqual([
      "The number 20000 is not in the facts or the owner's answer: remove it.",
    ])
  })

  it('does not let the article talk about its own sources', () => {
    expect(checkArticle(withText('The sources we used do not settle it.'), input)[0]).toContain(
      'The sources we',
    )
  })

  it('finds numbers that nobody gave, and allows known ones and counting', () => {
    expect(checkArticle(withText('Since 27 October 2026, in 3 steps, 15 roles.'), input)).toEqual(
      [],
    )
    expect(checkArticle(withText('It saves 40 hours.'), input)).toEqual([
      "The number 40 is not in the facts or the owner's answer: remove it.",
    ])
  })

  it('finds links to addresses the writer made up', () => {
    expect(checkArticle(withText('[Law](https://made-up.example) [Fact](f9)'), input)).toHaveLength(
      2,
    )
    expect(checkArticle(withText('[Our work](/work)'), input)).toEqual([])
  })

  it('finds too many links to one document, whichever facts they name', () => {
    const second = { ...fact, id: 'f2' }
    const problems = checkArticle(withText('[a](f1) [b](f2) [c](f2)'), {
      ...input,
      facts: [fact, second],
    })
    expect(problems).toHaveLength(1)
    expect(problems[0]).toContain('4 links lead to one document (facts f1, f2)')
  })

  it('finds wrong lengths and markup the blog does not support', () => {
    expect(checkArticle(article({ title: 'T'.repeat(90) }), input)).toEqual([
      'title has 90 characters, it must have 20–70.',
    ])

    expect(checkArticle(withText('\n| a | b |'), input)).toHaveLength(1)
  })
})

describe('resolveLinks', () => {
  it('puts in the source address, keeps site pages and drops anything else', () => {
    expect(
      resolveLinks(
        '[Guide](f1), [work](/work), [bad](https://made-up.example)',
        [fact],
        input.pages,
      ),
    ).toBe('[Guide](https://agency.example/guide.pdf), [work](/work), bad')
  })
})
