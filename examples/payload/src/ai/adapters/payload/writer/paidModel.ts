import type { Payload } from 'payload'
import type { AiConfig } from 'agent-site-blog-writer'
import { findModel, type AiModelId } from 'agent-site-blog-writer'
import { monthArticleSpendUsd, monthSpendUsd } from '../budget'
import { writerSettings } from './settings'

/** A reason the owner can act on; its text goes to Telegram as it is */
export class OwnerError extends Error {}

/** Access to a model, only while the monthly budget and the limit for articles last */
export async function paidModel(payload: Payload, id: AiModelId): Promise<AiConfig> {
  const apiKey = process.env.ANTHROPIC_API_KEY
  if (!apiKey) throw new OwnerError('ANTHROPIC_API_KEY is not set on the server.')
  const { ai } = await payload.findGlobal({ slug: 'settings', depth: 0 })
  const { monthlyLimitUsd } = await writerSettings(payload)
  if ((await monthSpendUsd(payload)) >= (ai?.monthlyBudgetUsd ?? 0)) {
    throw new OwnerError('The monthly AI budget is used up (Settings → AI).')
  }
  if ((await monthArticleSpendUsd(payload)) >= monthlyLimitUsd) {
    throw new OwnerError(
      'The monthly limit for articles is used up (Settings → AI → Article agent).',
    )
  }
  const model = findModel(id)
  return { provider: model.provider, model: model.id, apiKey }
}
