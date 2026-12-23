import { mkdirSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { reviewArticle } from '../../src/writer/review/reviewArticle'
import { estimateCostUsd, findModel, type Finding } from '../../src/index'
import { AUDIENCE, COMPANY } from '../fixtures/democompany/blog'
import { CASES, type CriticCase } from './cases'
import { grade, type Grade } from './graders'

// Quality of the critic: the real review step reads each article of cases.ts with its facts;
// code checks which known mistakes it quoted and how many remarks it made on a correct article.
// Calls the model (ANTHROPIC_API_KEY from .env): about $0.10 for both cases, one run.
//
//   npm run eval:critic                  every case, two runs each
//   npm run eval:critic -- first-try     only cases whose id contains a word
//   npm run eval:critic -- model=<id>    another critic model (default: the writer's, Sonnet)
//   npm run eval:critic -- runs=1        one run of each case
//
// Results go to evals/results/critic-<time>.json (not committed) to compare runs.

const args = process.argv.slice(2)
const option = (name: string) => args.find((arg) => arg.split('=')[0] === name)?.split('=')[1]
const filters = args.filter((arg) => !['model', 'runs'].includes(arg.split('=')[0]))
const MODEL = option('model') ?? 'claude-sonnet-5-5'
// The critic varies from run to run: one run says little
const RUNS = Number(option('runs') ?? 2)

const apiKey = process.env.ANTHROPIC_API_KEY
if (!apiKey) throw new Error('ANTHROPIC_API_KEY is not set')
const model = findModel(MODEL)

const cases = CASES.filter(
  (item) => !filters.length || filters.some((word) => item.id.includes(word)),
)
if (!cases.length) throw new Error(`No case matches: ${filters.join(' ')}`)

type Result = Grade & { id: string; run: number; list: Finding[]; costUsd: number; ms: number }

async function runCase(evalCase: CriticCase, run: number): Promise<Result> {
  const started = Date.now()
  const { findings, usage } = await reviewArticle(
    evalCase.article,
    {
      title: evalCase.title,
      angle: evalCase.angle,
      company: COMPANY,
      audience: AUDIENCE,
      now: new Date(evalCase.now),
      ownerAnswer: evalCase.ownerAnswer,
      facts: evalCase.facts,
      pages: [],
      example: '',
    },
    { provider: model.provider, model: model.id, apiKey: apiKey as string, reasoning: 'medium' },
  )
  return {
    id: evalCase.id,
    run,
    list: findings,
    ...grade(evalCase, findings),
    costUsd: estimateCostUsd(usage, model.id),
    ms: Date.now() - started,
  }
}

const results = await Promise.all(
  cases.flatMap((evalCase) =>
    Array.from({ length: RUNS }, (_, index) => runCase(evalCase, index + 1)),
  ),
)

for (const result of results) {
  console.log(
    `\n${result.pass ? '✓' : '✗'} ${result.id} #${result.run}: ${result.findings} findings, ${(result.ms / 1000).toFixed(0)} s, $${result.costUsd.toFixed(3)}`,
  )
  for (const item of result.catches) {
    console.log(
      `  ${item.found ? '✓' : item.required ? '✗' : '·'} ${item.id}${item.found ? ` (${item.found.problem}${item.problems.includes(item.found.problem) ? '' : ', expected ' + item.problems.join('/')})` : ''}`,
    )
  }
  for (const reason of result.reasons) console.log(`  ! ${reason}`)
  for (const finding of result.list) console.log(`    - ${finding.problem}: “${finding.passage}”`)
}

const cost = results.reduce((sum, result) => sum + result.costUsd, 0)
console.log(
  `\nRuns: ${results.filter((result) => result.pass).length}/${results.length} passed. ${model.id}, $${cost.toFixed(2)}`,
)

const folder = path.join(import.meta.dirname, '..', 'results')
mkdirSync(folder, { recursive: true })
const file = path.join(folder, `critic-${new Date().toISOString().replace(/[:.]/g, '-')}.json`)
writeFileSync(file, JSON.stringify({ model: model.id, results }, null, 2) + '\n')
console.log(`Saved to ${file}`)
