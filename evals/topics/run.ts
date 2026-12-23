import { mkdirSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { estimateCostUsd, findModel } from '../../src/index'
import {
  suggestTopics,
  type BlogCategory,
  type BlogPost,
  type RejectedTopic,
  type Topic,
} from '../../src/index'
import { AUDIENCE, AVOID, CATEGORIES, COMPANY, POSTS } from '../fixtures/democompany/blog'
import { CASES, type TopicCase } from './cases'
import { grade, type CheckResult } from './graders'
import { judge, topicPasses, type JudgeVerdict } from './judge'

// Quality of the topic list: the real topic step (prompt, schema, code check) runs on every
// case in cases.ts with the blog of the demo company (evals/fixtures/democompany/blog.ts); code checks and a judge model grade the list.
// Calls the model (ANTHROPIC_API_KEY from .env): about $0.10 a case and run, most of it the editor.
//
//   npm run eval:topics                   every case
//   npm run eval:topics -- traps          only cases whose id or kind contains a word
//   npm run eval:topics -- nojudge        code checks only (cheaper)
//   npm run eval:topics -- model=<id>     another editor model (default: the writer's, Sonnet)
//   npm run eval:topics -- runs=1         one run of each case instead of two
//   npm run eval:topics -- noreview       the editor alone, without the review step
//
// Results go to evals/results/topics-<time>.json (not committed) to compare runs.

const args = process.argv.slice(2)
const option = (name: string) => args.find((arg) => arg.split('=')[0] === name)?.split('=')[1]
const filters = args.filter(
  (arg) => !['nojudge', 'noreview', 'model', 'runs'].includes(arg.split('=')[0]),
)
const USE_JUDGE = !args.includes('nojudge')
const REVIEW = !args.includes('noreview')
const EDITOR = option('model') ?? 'claude-sonnet-5-5'
const JUDGE = 'claude-sonnet-5-5'
// One run of a case says little: the editor and the judge both vary. Two by default
const RUNS = Number(option('runs') ?? 2)

const apiKey = process.env.ANTHROPIC_API_KEY
if (!apiKey) throw new Error('ANTHROPIC_API_KEY is not set')

type Blog = {
  company: string
  audience: string
  avoid: string[]
  categories: BlogCategory[]
  posts: BlogPost[]
}
const blog: Blog = {
  company: COMPANY,
  audience: AUDIENCE,
  avoid: AVOID,
  categories: CATEGORIES,
  posts: POSTS,
}

const cases = CASES.filter(
  (evalCase) =>
    !filters.length || filters.some((word) => evalCase.id.includes(word) || evalCase.kind === word),
)
if (!cases.length) throw new Error(`No case matches: ${filters.join(' ')}`)

type CaseResult = {
  id: string
  run: number
  topics: Topic[]
  rejected: RejectedTopic[]
  checks: CheckResult[]
  judge?: Omit<JudgeVerdict, 'usage'>
  goodTopics: number
  pass: boolean
  costUsd: number
  ms: number
  error?: string
}

async function runCase(evalCase: TopicCase, run: number): Promise<CaseResult> {
  const started = Date.now()
  try {
    const editor = findModel(EDITOR)
    const { topics, rejected, usage } = await suggestTopics(
      {
        findings: evalCase.findings,
        company: blog.company,
        avoid: blog.avoid,
        posts: blog.posts,
        categories: blog.categories,
        audience: blog.audience,
        now: new Date(evalCase.now),
      },
      { provider: editor.provider, model: editor.id, apiKey: apiKey!, review: REVIEW },
    )
    let costUsd = usage ? estimateCostUsd(usage, editor.id) : 0
    const checks = grade(evalCase, topics, rejected)

    let verdict: JudgeVerdict | undefined
    if (USE_JUDGE) {
      const judgeModel = findModel(JUDGE)
      verdict = await judge(
        {
          ...blog,
          now: evalCase.now,
          notes: evalCase.findings.notes,
          topics,
          expectation: evalCase.expectation,
        },
        { provider: judgeModel.provider, model: judgeModel.id, apiKey: apiKey! },
      )
      costUsd += estimateCostUsd(verdict.usage, judgeModel.id)
    }
    const goodTopics = verdict ? verdict.topics.filter(topicPasses).length : topics.length
    // "complete" is shown, not counted: the judge names a different missing topic every time
    const judged = !verdict || (goodTopics === topics.length && verdict.mix)

    return {
      id: evalCase.id,
      run,
      topics,
      rejected,
      checks,
      judge: verdict && {
        topics: verdict.topics,
        mix: verdict.mix,
        complete: verdict.complete,
        listProblems: verdict.listProblems,
      },
      goodTopics,
      pass: checks.every((check) => check.pass) && judged,
      costUsd,
      ms: Date.now() - started,
    }
  } catch (error) {
    return {
      id: evalCase.id,
      run,
      topics: [],
      rejected: [],
      checks: [],
      goodTopics: 0,
      pass: false,
      costUsd: 0,
      ms: Date.now() - started,
      error: error instanceof Error ? error.message : String(error),
    }
  }
}

// All cases and runs at once: there are few, and each is one editor call and one judge call
const results = await Promise.all(
  cases.flatMap((evalCase) =>
    Array.from({ length: RUNS }, (_, index) => runCase(evalCase, index + 1)),
  ),
)
for (const result of results) {
  console.log(
    `\n${result.pass ? 'PASS' : 'FAIL'}  ${result.id} #${result.run}  (${(result.ms / 1000).toFixed(0)} s, $${result.costUsd.toFixed(3)})`,
  )
  if (result.error) console.log(`      error: ${result.error}`)
  result.topics.forEach((topic, index) => {
    const verdict = result.judge?.topics[index]
    const mark = !verdict ? '·' : topicPasses(verdict) ? '✓' : '✗'
    console.log(`  ${mark} ${topic.title}  🔎 ${topic.searchQuery}`)
    for (const problem of verdict?.problems ?? []) console.log(`      – ${problem}`)
  })
  for (const item of result.rejected.filter((item) => item.reason.startsWith('review:'))) {
    console.log(`  − dropped by review: ${item.title} (${item.reason.slice(8).trim()})`)
  }
  for (const check of result.checks.filter((item) => !item.pass)) {
    console.log(`  ✗ ${check.name}${check.detail ? ` — ${check.detail}` : ''}`)
  }
  if (result.judge && !result.judge.mix) console.log('  ✗ judge: the topics are too alike')
  if (result.judge && !result.judge.complete)
    console.log('  ~ judge (not counted): the list misses a strong topic or has weak ones')
  for (const problem of result.judge?.listProblems ?? []) console.log(`      – ${problem}`)
}

const topics = results.reduce((sum, result) => sum + result.topics.length, 0)
const good = results.reduce((sum, result) => sum + result.goodTopics, 0)
const cost = results.reduce((sum, result) => sum + result.costUsd, 0)
for (const evalCase of cases) {
  const runs = results.filter((result) => result.id === evalCase.id)
  const ofCase = runs.reduce((sum, result) => sum + result.topics.length, 0)
  const goodOfCase = runs.reduce((sum, result) => sum + result.goodTopics, 0)
  console.log(
    `\n${evalCase.id}: ${runs.filter((result) => result.pass).length}/${runs.length} runs passed` +
      (USE_JUDGE ? `, good topics ${goodOfCase}/${ofCase}` : ''),
  )
}
console.log(
  `\nRuns: ${results.filter((result) => result.pass).length}/${results.length} passed. ` +
    (USE_JUDGE ? `Good topics: ${good}/${topics}. ` : '') +
    `Cost: $${cost.toFixed(3)}`,
)

const folder = path.join(import.meta.dirname, '..', 'results')
mkdirSync(folder, { recursive: true })
const file = path.join(folder, `topics-${new Date().toISOString().replace(/[:.]/g, '-')}.json`)
writeFileSync(
  file,
  JSON.stringify(
    { editor: EDITOR, review: REVIEW, judge: USE_JUDGE ? JUDGE : null, results },
    null,
    2,
  ),
)
console.log(`Saved to ${path.relative(process.cwd(), file)}`)
