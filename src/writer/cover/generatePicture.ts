import { createOpenAI } from '@ai-sdk/openai'
import { generateImage } from 'ai'

// The cover drawn by an image model from the prompt of suggestPicture. OpenAI, because the
// Anthropic API does not make pictures. The size is already 3:2; preparePhoto brings it to
// the size of every cover.

export const PICTURE_MODEL = 'gpt-image-2.6-sunburst'
// Billed in image tokens; at high quality and 1536x1024 one picture comes to about this
export const USD_PER_PICTURE = 0.1

export type PictureConfig = { apiKey: string; model?: string }

export async function generatePicture(prompt: string, config: PictureConfig): Promise<Buffer> {
  const openai = createOpenAI({ apiKey: config.apiKey })
  const { image } = await generateImage({
    model: openai.image(config.model ?? PICTURE_MODEL),
    prompt,
    size: '1536x1024',
    providerOptions: { openai: { quality: 'high', background: 'opaque' } },
    // A failed picture is paid too: one more try, not three
    maxRetries: 1,
  })
  return Buffer.from(image.uint8Array)
}
