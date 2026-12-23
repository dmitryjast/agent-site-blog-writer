import sharp from 'sharp'
import { COVER_SIZE } from './size'

const MIN_WIDTH = 800 // narrower looks blurred across the article

/** The photo cannot be used; the message is for the person who sent it */
export class PhotoError extends Error {}

/**
 * Any photo → a 3:2 JPEG for the web. The crop keeps the most detailed part of the picture.
 * Everything the camera wrote into the file (place, date, device) is left out.
 */
export async function preparePhoto(photo: Buffer): Promise<Buffer> {
  // Phones store the picture lying on its side with a note how to turn it
  const upright = await sharp(photo)
    .rotate()
    .toBuffer({ resolveWithObject: true })
    .catch(() => {
      throw new PhotoError(
        'This file could not be read as a photo. Send it as a photo, not as a file.',
      )
    })
  if (upright.info.width < MIN_WIDTH) {
    throw new PhotoError(
      `The photo is ${upright.info.width} pixels wide, at least ${MIN_WIDTH} are needed.`,
    )
  }
  const width = Math.min(COVER_SIZE.width, upright.info.width)
  return sharp(upright.data)
    .resize({
      width,
      height: Math.round((width * COVER_SIZE.height) / COVER_SIZE.width),
      fit: 'cover',
      position: sharp.strategy.attention,
    })
    .flatten({ background: '#ffffff' })
    .jpeg({ quality: 82, mozjpeg: true })
    .toBuffer()
}
