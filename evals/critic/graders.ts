import type { Finding } from '../../src/index'
import type { CriticCase, Expected } from './cases'

export type Catch = Expected & { found?: Finding }
export type Grade = { catches: Catch[]; findings: number; pass: boolean; reasons: string[] }

/** Free and exact: which known mistakes the critic quoted, and how many remarks it made */
export function grade(evalCase: CriticCase, findings: Finding[]): Grade {
  const catches = evalCase.expected.map((expected) => ({
    ...expected,
    found: findings.find(
      (finding) => expected.pattern.test(finding.passage) || expected.pattern.test(finding.fix),
    ),
  }))
  const reasons = [
    ...catches
      .filter((item) => item.required && !item.found)
      .map((item) => `missed ${item.id}: ${item.why}`),
    ...(evalCase.maxFindings !== undefined && findings.length > evalCase.maxFindings
      ? [`${findings.length} findings on a correct article (at most ${evalCase.maxFindings})`]
      : []),
  ]
  return { catches, findings: findings.length, pass: reasons.length === 0, reasons }
}
