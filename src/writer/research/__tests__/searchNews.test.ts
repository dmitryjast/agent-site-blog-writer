import { generateText } from 'ai'
import { describe, expect, it, vi } from 'vitest'
import { searchNews } from '../searchNews'

vi.mock('ai', async (original) => ({ ...(await original<object>()), generateText: vi.fn() }))

const usage = { inputTokens: 100, outputTokens: 10, totalTokens: 110 }
const page = (url: string) => ({ type: 'source', sourceType: 'url', url, title: url })
const cite = (text: string, url: string) => ({
  type: 'text',
  text,
  citations: [{ source: { sourceType: 'url', url } }],
})

const input = {
  directions: ['Agents'],
  audience: 'Owners',
  watchlist: [{ name: 'Vendor', domains: ['vendor.example'], kind: 'official' as const }],
  now: new Date('2026-12-22T10:00:00Z'),
}
const config = { model: 'claude-haiku-5-5', apiKey: 'test' }

describe('searchNews', () => {
  it('searches the followed sites and the open web, with one list of sources', async () => {
    vi.mocked(generateText)
      .mockResolvedValueOnce({
        content: [cite('Vendor launched agents.', 'https://vendor.example/agents')],
        sources: [page('https://vendor.example/agents')],
        usage,
      } as never)
      .mockResolvedValueOnce({
        content: [
          cite('A study measured them.', 'https://study.example/report'),
          cite('Vendor again.', 'https://vendor.example/agents'),
        ],
        sources: [page('https://study.example/report'), page('https://vendor.example/agents')],
        usage,
      } as never)

    const result = await searchNews(input, config)
    expect(result.sources.map((source) => [source.id, source.kind])).toEqual([
      ['s1', 'official'],
      ['s2', 'other'],
    ])
    expect(result.notes).toContain('Vendor again. [s1]')
    expect(result.usage.inputTokens).toBe(200)
    expect(result.problems).toEqual([])
  })

  it('drops notes without a single source and reports failed searches', async () => {
    vi.mocked(generateText)
      .mockResolvedValueOnce({
        content: [
          {
            type: 'tool-result',
            toolName: 'web_search',
            output: { errorCode: 'max_uses_exceeded' },
          },
          { type: 'text', text: 'A new model launched yesterday.' },
        ],
        sources: [],
        usage,
      } as never)
      .mockResolvedValueOnce({
        content: [cite('A study measured them.', 'https://study.example/report')],
        sources: [page('https://study.example/report')],
        usage,
      } as never)

    const result = await searchNews(input, config)
    expect(result.notes).not.toContain('new model')
    expect(result.problems).toEqual([
      'watchlist: a search failed (max_uses_exceeded)',
      'watchlist: notes without sources were dropped',
    ])
  })
})
