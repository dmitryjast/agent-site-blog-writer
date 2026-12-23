import { describe, expect, it } from 'vitest'
import { buildResearchPrompt } from '../prompt'

const input = {
  directions: ['Invoices', 'Chatbots'],
  audience: 'Shop owners',
  watchlist: [
    { name: 'Vendor', domains: ['vendor.example'], kind: 'official' as const },
    { name: 'Author', domains: ['author.example'], kind: 'expert' as const },
  ],
  now: new Date('2026-12-21T10:00:00Z'),
  maxAgeDays: 45,
}

describe('buildResearchPrompt', () => {
  it('gives the date, the window, the directions and who to follow', () => {
    const prompt = buildResearchPrompt(input)
    expect(prompt).toContain('Today is 2026-12-21. Look for stories from the last 45 days.')
    expect(prompt).toContain('- Invoices\n- Chatbots')
    expect(prompt).toContain('Companies and regulators: Vendor')
    expect(prompt).toContain('Authors: Author')
  })

  it('limits one pass to the followed sites and sends the other past them', () => {
    const watched = buildResearchPrompt({ ...input, pass: 'watchlist' })
    expect(watched).toContain('limited to the sites of these companies')
    expect(watched).toContain('Companies and regulators: Vendor')
    const open = buildResearchPrompt({ ...input, pass: 'open' })
    expect(open).toContain('are searched separately')
    expect(open).toContain('search for its original')
  })

  it('replaces the directions with the subject the owner chose', () => {
    const prompt = buildResearchPrompt({
      ...input,
      subject: 'Robots for shops',
      queries: ['cleaning robot price'],
    })
    expect(prompt).toContain('Subject: Robots for shops')
    expect(prompt).toContain('- cleaning robot price')
    expect(prompt).not.toContain('Invoices')
    expect(prompt).not.toContain('Vendor')
  })
})
