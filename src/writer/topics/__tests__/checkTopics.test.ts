import { describe, expect, it } from 'vitest'
import { checkTopics, titleOverlap } from '../checkTopics'
import { buildTopicsPrompt } from '../prompt'
import { buildTopicsSchema, type Topic } from '../schema'

const topic = (title: string, sourceIds = ['s1']): Topic => ({
  title,
  sourceIds,
  angle: '',
  // The title's own words: the query check passes unless a test changes it
  searchQuery: `how ${title}`,
  insight: 'What the first results do not say about it',
  whyNow: '',
  readerValue: '',
  category: 'websites',
  differsFromBlog: '',
  ownerQuestion: '',
  factsToCheck: [],
})

describe('checkTopics', () => {
  it('rejects a topic without a source', () => {
    const result = checkTopics([topic('Invoices from chat messages', [])], [])
    expect(result.topics).toEqual([])
    expect(result.rejected[0].reason).toBe('no source')
  })

  it('rejects a re-worded title of an existing post and of another topic', () => {
    const { topics, rejected } = checkTopics(
      [
        topic('What does a business website cost in 2027?'),
        topic('Electronic invoices: what small shops must change'),
        topic('What small shops must change for electronic invoices'),
      ],
      ['What a business website actually costs in 2027'],
    )
    expect(topics.map((item) => item.title)).toEqual([
      'Electronic invoices: what small shops must change',
    ])
    expect(rejected.map((item) => item.reason)).toEqual([
      'repeats the post "What a business website actually costs in 2027"',
      'repeats the topic "Electronic invoices: what small shops must change"',
    ])
  })

  it('rejects a topic without a search query or an insight', () => {
    const { rejected } = checkTopics(
      [
        { ...topic('Alpha'), searchQuery: 'agents' },
        { ...topic('Bravo'), insight: 'Something new' },
      ],
      [],
    )
    expect(rejected.map((item) => item.reason)).toEqual(['no search query', 'no insight'])
  })

  it('rejects a topic whose title does not use its search query', () => {
    const { rejected } = checkTopics(
      [
        {
          ...topic('Gemini agent: what to check first'),
          searchQuery: 'AI agent with its own email address',
        },
      ],
      [],
    )
    expect(rejected[0].reason).toBe('the title does not use the search query')
  })

  it('does not count the words every title of the blog has', () => {
    const { topics } = checkTopics(
      [
        topic('WhatsApp Business AI Agent for Small Business: What It Can Do'),
        topic('Gemini Agent in Google Workspace: What a Small Business Can Hand Over'),
      ],
      [],
    )
    expect(topics).toHaveLength(2)
  })

  it('does not offer an idea again', () => {
    const { rejected } = checkTopics([topic('Alpha shops and robots')], [], ['Robots, alpha shops'])
    expect(rejected[0].reason).toContain('was offered before')
  })

  it('keeps the first five and never pads a short list', () => {
    const names = ['Alpha', 'Bravo', 'Charlie', 'Delta', 'Echo', 'Foxtrot']
    expect(
      checkTopics(
        names.map((name) => topic(name)),
        [],
      ).topics,
    ).toHaveLength(5)
    expect(checkTopics([topic('Alpha')], []).topics).toHaveLength(1)
  })
})

describe('buildTopicsPrompt', () => {
  it('gives the date, and keeps ideas nobody wrote apart from the posts', () => {
    const prompt = buildTopicsPrompt({
      findings: { notes: '', sources: [] },
      company: 'C',
      posts: [],
      earlier: [{ title: 'Unwritten', angle: 'A' }],
      categories: [],
      audience: 'R',
      explainIn: 'English',
      now: new Date('2026-12-21T10:00:00Z'),
    })
    expect(prompt).toContain('Today is 2026-12-21')
    expect(prompt).toMatch(/<existing_posts>\nnone yet\n<\/existing_posts>/)
    expect(prompt).toMatch(/<earlier_ideas>\n- Unwritten: A/)
  })

  it('shows the sections of the posts and what the blog does not cover', () => {
    const prompt = buildTopicsPrompt({
      findings: { notes: '', sources: [] },
      company: 'C',
      posts: [
        {
          title: 'Website chatbot',
          path: '/blog/chatbot',
          published: true,
          excerpt: 'E',
          category: 'ai',
          date: '2026-12-15',
          headings: ['Visitors cannot tell it is a bot', 'Prices'],
        },
      ],
      categories: [],
      audience: 'R',
      explainIn: 'English',
      now: new Date('2026-12-22T10:00:00Z'),
      avoid: ['Tax and invoicing'],
    })
    expect(prompt).toContain('sections: Visitors cannot tell it is a bot | Prices')
    expect(prompt).toContain('does not cover:\n- Tax and invoicing')
  })
})

describe('titleOverlap', () => {
  it('ignores filler words and keeps different subjects apart', () => {
    expect(titleOverlap('How to do it', 'What is it for')).toBe(0)
    expect(
      titleOverlap('What a support plan should include', 'Which chatbot answers are worth it'),
    ).toBe(0)
  })
})

describe('buildTopicsSchema', () => {
  it('accepts only known categories and found sources', () => {
    const schema = buildTopicsSchema(['websites'], ['s1'])
    expect(schema.safeParse({ topics: [topic('Fine')] }).success).toBe(true)
    expect(schema.safeParse({ topics: [topic('Bad source', ['s9'])] }).success).toBe(false)
    expect(
      schema.safeParse({ topics: [{ ...topic('Bad category'), category: 'news' }] }).success,
    ).toBe(false)
  })
})
