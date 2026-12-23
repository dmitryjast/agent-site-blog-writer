import { describe, expect, it } from 'vitest'
import { onePerSide } from '../planQueries'

describe('onePerSide', () => {
  it('keeps one search per side, in a fixed order, without empty ones', () => {
    expect(
      onePerSide([
        { side: 'problems', query: 'cleaning robot complaints' },
        { side: 'offer', query: ' cleaning robot price ' },
        { side: 'offer', query: 'another price query' },
        { side: 'data', query: '  ' },
      ]),
    ).toEqual([
      { side: 'offer', query: 'cleaning robot price' },
      { side: 'problems', query: 'cleaning robot complaints' },
    ])
  })
})
