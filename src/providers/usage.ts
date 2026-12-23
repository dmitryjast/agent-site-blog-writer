import type { LanguageModelUsage } from 'ai'

/** Tokens of several calls as one: for the spend of a step that calls the model more than once */
export function addUsage(usages: LanguageModelUsage[]): LanguageModelUsage {
  if (usages.length === 1) return usages[0]
  const sum = (key: 'inputTokens' | 'outputTokens' | 'totalTokens') =>
    usages.reduce((total, usage) => total + (usage[key] ?? 0), 0)
  return {
    ...usages[0],
    inputTokens: sum('inputTokens'),
    outputTokens: sum('outputTokens'),
    totalTokens: sum('totalTokens'),
  }
}
