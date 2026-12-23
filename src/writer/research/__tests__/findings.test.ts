import { describe, expect, it } from 'vitest'
import { collectFindings } from '../findings'

const cite = (url: string, title?: string) => ({ source: { sourceType: 'url', url, title } })

describe('collectFindings', () => {
  it('numbers the cited pages and marks the statements they support', () => {
    const { notes, sources } = collectFindings(
      [
        { type: 'text', text: 'A rule changed.', citations: [cite('https://a.example/1', 'Rule')] },
        { type: 'tool-call' },
        {
          type: 'text',
          text: ' Prices rose.',
          citations: [cite('https://b.example/2'), cite('https://a.example/1', 'Rule')],
        },
      ],
      [{ url: 'https://b.example/2', title: 'Prices', age: '3 days ago' }],
    )
    expect(notes).toBe('A rule changed. [s1] Prices rose. [s2] [s1]')
    expect(sources).toEqual([
      { id: 's1', url: 'https://a.example/1', title: 'Rule', age: null, kind: 'other' },
      { id: 's2', url: 'https://b.example/2', title: 'Prices', age: '3 days ago', kind: 'other' },
    ])
  })

  it('does not take a link typed by the model for a source', () => {
    const { sources } = collectFindings(
      [{ type: 'text', text: 'See https://made-up.example/story' }],
      [{ url: 'https://found.example', title: 'Found but not cited', age: null }],
    )
    expect(sources).toEqual([])
  })

  it('ignores citations that are not web addresses', () => {
    const { notes, sources } = collectFindings(
      [{ type: 'text', text: 'Text.', citations: [cite('javascript:alert(1)'), cite('nonsense')] }],
      [],
    )
    expect(sources).toEqual([])
    expect(notes).toBe('Text.')
  })
})

describe('source labels', () => {
  const watchlist = [
    { name: 'Vendor', domains: ['vendor.example'], kind: 'official' as const },
    { name: 'Author', domains: ['author.example'], kind: 'expert' as const },
  ]
  const kindOf = (url: string) =>
    collectFindings([{ type: 'text', text: 'Text.', citations: [cite(url)] }], [], watchlist)
      .sources[0].kind

  it('come from the domain, subdomains included', () => {
    expect(kindOf('https://vendor.example/news')).toBe('official')
    expect(kindOf('https://docs.vendor.example/prices')).toBe('official')
    expect(kindOf('https://author.example/post')).toBe('expert')
  })

  it('are not given to look-alike domains', () => {
    expect(kindOf('https://fakevendor.example/news')).toBe('other')
    expect(kindOf('https://vendor.example.evil.example/news')).toBe('other')
  })
})
