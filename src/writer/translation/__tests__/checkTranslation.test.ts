import { describe, expect, it } from 'vitest'
import { resolveLinks } from '../../article/links'
import type { Article } from '../../article/schema'
import { checkTranslation } from '../checkTranslation'

const article = (body: string): Article => ({
  title: '',
  excerpt: '',
  metaTitle: '',
  metaDescription: '',
  body,
})
const english = article('Since 2026.\n\n## Why?\n\n- [Guide](f1)\n- [Ours](/work)')

describe('checkTranslation', () => {
  it('accepts a translation with the same structure, links and numbers', () => {
    const spanish = article('Desde 2026.\n\n## ¿Por qué?\n\n- [Guía](f1)\n- [Lo nuestro](/work)')
    expect(checkTranslation(english, spanish)).toEqual([])
  })

  it('finds a lost section, list item, link and number', () => {
    expect(checkTranslation(english, article('Texto.\n\n- [Guía](f1)'))).toEqual([
      '## headings: 1 in English, 0 in Spanish.',
      'List items: 2 in English, 1 in Spanish.',
      'Link targets must stay: f1, /work; now: f1.',
      'The number 2026 is missing.',
    ])
  })
})

describe('links in another language', () => {
  it('lead to the address in that language, or become text when there is no such page', () => {
    const pages = [
      { path: '/work', title: 'Work', address: '/es/work' },
      { path: '/blog/a', title: 'A', address: null },
    ]
    expect(resolveLinks('[Trabajos](/work) [Artículo](/blog/a)', [], pages)).toBe(
      '[Trabajos](/es/work) Artículo',
    )
  })
})
