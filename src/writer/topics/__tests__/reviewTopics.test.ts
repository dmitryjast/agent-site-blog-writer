import { generateText } from 'ai'
import { describe, expect, it, vi } from 'vitest'
import { reviewTopics } from '../reviewTopics'
import type { Topic } from '../schema'

vi.mock('ai', async (original) => ({ ...(await original<object>()), generateText: vi.fn() }))

const topic = (title: string): Topic => ({
  title,
  searchQuery: title,
  angle: '',
  whyNow: '',
  insight: '',
  readerValue: '',
  category: 'automation',
  sourceIds: ['s1'],
  differsFromBlog: '',
  ownerQuestion: '',
  factsToCheck: [],
})

const input = {
  findings: { notes: 'Notes [s1]', sources: [] },
  company: 'A studio',
  posts: [],
  categories: [{ slug: 'automation', name: 'Automation', description: '' }],
  audience: 'Owners',
  now: new Date('2026-12-22'),
}
const config = { provider: 'anthropic' as const, model: 'claude-sonnet-5-5', apiKey: 'test' }

describe('reviewTopics', () => {
  it('drops the topics the reviewer finds weak and says why', async () => {
    vi.mocked(generateText).mockResolvedValueOnce({
      output: {
        verdicts: [
          { number: 1, keep: true, reason: '' },
          { number: 2, keep: false, reason: 'Nobody types this query.' },
        ],
      },
      usage: { inputTokens: 1, outputTokens: 1, totalTokens: 2 },
    } as never)
    const result = await reviewTopics(
      [topic('Alpha'), topic('Bravo'), topic('Charlie')],
      input,
      config,
    )
    // Charlie was not mentioned: it stays
    expect(result.topics.map((item) => item.title)).toEqual(['Alpha', 'Charlie'])
    expect(result.rejected).toEqual([
      { title: 'Bravo', reason: 'review: Nobody types this query.' },
    ])
  })

  it('does not call the model for an empty list', async () => {
    vi.mocked(generateText).mockClear()
    expect((await reviewTopics([], input, config)).usage).toBeNull()
    expect(generateText).not.toHaveBeenCalled()
  })
})
