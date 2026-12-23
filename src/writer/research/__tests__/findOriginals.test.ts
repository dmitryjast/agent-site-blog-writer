import { expect, it } from 'vitest'
import { choosePages } from '../findOriginals'

it('leaves drafts for the end', () => {
  const pages = choosePages(
    [
      { url: 'https://agency.example/first-draft-code', kind: 'official' },
      { url: 'https://agency.example/faq', kind: 'official' },
    ],
    [{ url: 'https://news.example/b', kind: 'other' }],
    3,
  )
  expect(pages.at(-1)).toBe('https://agency.example/first-draft-code')
})

it('reads official originals first, then the news, each page once', () => {
  const pages = choosePages(
    [
      { url: 'https://blog.example/a', kind: 'other' },
      { url: 'https://agency.example/guide.pdf#page=3', kind: 'official' },
    ],
    [
      { url: 'https://agency.example/guide.pdf', kind: 'official' },
      { url: 'https://news.example/b', kind: 'expert' },
      { url: 'https://news.example/c', kind: 'other' },
    ],
    3,
  )
  expect(pages).toEqual([
    'https://agency.example/guide.pdf',
    'https://blog.example/a',
    'https://news.example/b',
  ])
})
