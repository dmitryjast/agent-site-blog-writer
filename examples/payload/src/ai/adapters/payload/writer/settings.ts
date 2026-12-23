import type { Payload } from 'payload'
import type { AiModelId } from 'agent-site-blog-writer'
import type { Schedule } from './schedule'
import { AUDIENCE, AVOID, DIRECTIONS } from './sources'

export type WriterSettings = Schedule & {
  enabled: boolean
  model: AiModelId
  monthlyLimitUsd: number
  explainIn: string
  audience: string
  directions: string[]
  /** What the blog does not write about */
  avoid: string[]
  autopilot: Autopilot | null
}

export type AutopilotCover = 'generated' | 'pattern' | 'none'
/** Settings of the autopilot; null when it is off (it also needs the schedule on) */
export type Autopilot = { cover: AutopilotCover; answerHours: number; publishAfterHours: number }

/** Settings → AI → Article agent */
export async function writerSettings(payload: Payload): Promise<WriterSettings> {
  const { ai } = await payload.findGlobal({ slug: 'settings', depth: 0 })
  const writer = ai?.writer
  const directions = lines(writer?.directions)
  const avoid = lines(writer?.avoid)
  return {
    enabled: writer?.enabled ?? false,
    days: writer?.days ?? [],
    everyWeeks: writer?.everyWeeks ?? 1,
    hour: writer?.hour ?? 10,
    model: writer?.model ?? 'claude-sonnet-5-5',
    monthlyLimitUsd: writer?.monthlyLimitUsd ?? 0,
    explainIn: writer?.explainIn || 'English',
    audience: writer?.audience || AUDIENCE,
    directions: directions.length > 0 ? directions : DIRECTIONS,
    // Empty is a choice here: the owner may want no limits
    avoid: writer?.avoid === undefined || writer?.avoid === null ? AVOID : avoid,
    autopilot:
      writer?.enabled && writer?.autopilot
        ? {
            cover: writer.autopilotCover ?? 'generated',
            answerHours: writer.answerHours ?? 12,
            publishAfterHours: writer.publishAfterHours ?? 12,
          }
        : null,
  }
}

function lines(text: string | null | undefined): string[] {
  return (text ?? '')
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
}
