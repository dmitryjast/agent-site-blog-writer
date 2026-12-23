import { generateText, Output, type LanguageModelUsage } from 'ai'
import { z } from 'zod'
import { getModel, type AiConfig } from '../../providers/model'
import type { Article } from '../article/schema'

const MAX_LENGTH = 1200

// Added by code, so that no prompt goes out without them
const ALWAYS =
  'Clean modern 3D illustration, soft studio light, matte materials, plain light background. Horizontal 3:2, the subject in the middle with calm space around it. No text, letters, numbers, logos or readable screens. No people.'

const PictureSchema = z.object({ prompt: z.string() })

const INSTRUCTIONS = `You are the art director of the blog of a company that builds websites, AI assistants and automation. For the given article you write one prompt for an image generator (ChatGPT, Midjourney, Gemini, or the API of an image model): the picture goes on top of the article.

The blog has one look, so every cover is in the same style: a clean, modern 3D illustration with soft studio light, matte materials and a plain light background, like the covers of a technology company's product blog. Not a photograph of an office, not a still life of everyday things.

What is in the picture:
- One central idea that belongs to this article only: if the same picture would fit another post of the blog, it is too general. Show the subject of the article itself (a search answer that names one business, a chat window that hands over to a calendar, a price card split into parts, a store catalogue feeding an AI assistant), not a general picture of "data" or "automation".
- At most three kinds of objects, large and readable from afar. Possible objects: interface cards and panels, chat bubbles, forms with empty fields, a search bar with results, a list or a pipeline, connected blocks, a calendar, a phone or a laptop with abstract shapes on its screen, a price tag, a map pin. Pick what fits; never all of them, and no funnel, tray or "held back" card unless the article is about sorting or holding things back.
- Every object is recognisable at once as a piece of an interface or a device: a panel with a top bar, a card with an image square and lines, a chat bubble with dots, a search bar with a magnifier, simple icons (a shop, a pin, a calendar). Plain blocks, bars and cubes read as a chart, not as the article.
- Never the worn-out pictures of technology: robots, humanoids, glowing brains, circuits, holograms, padlocks over data, handshakes, people. And never everyday objects as a metaphor: keys, locks, mailboxes, filing cabinets, envelopes, books, plants.
- No text: shapes, lines and dots stand for words and numbers. The same picture is used in several languages.

How to write it:
- Describe only the objects, how they are arranged, the angle and which object has which colour, in 40 to 70 words. The style, the light, the background and the rule against text are added by code: do not repeat them.
- Most surfaces white and light grey, the main object in the main colour of the brand, one small accent in the accent colour, by their names.
- Write in English, as plain sentences, without parameters of a particular generator and without the title of the article.`

/** A prompt for an image generator: used by the owner by hand, or by generatePicture */
export async function suggestPicture(
  input: { article: Article; brandColors: string },
  config: AiConfig,
): Promise<{ prompt: string; usage: LanguageModelUsage }> {
  const { article, brandColors } = input
  const headings = article.body.split('\n').filter((line) => line.startsWith('## '))
  const { output, usage } = await generateText({
    model: getModel(config),
    instructions: INSTRUCTIONS,
    prompt: `Title: ${article.title}
Summary: ${article.excerpt}
Sections:
${headings.join('\n')}

Colours of the brand: ${brandColors}`,
    output: Output.object({ schema: PictureSchema }),
    maxRetries: 2,
  })
  const scene = output.prompt.replace(/\s+/g, ' ').trim()
  if (!scene) throw new Error('No prompt for a picture was written')
  return { prompt: `${scene.slice(0, MAX_LENGTH)}\n\n${ALWAYS}`, usage }
}
