import sharp from 'sharp'
import { describe, expect, it } from 'vitest'
import { drawPattern, patternSvg } from '../drawPattern'
import { preparePhoto } from '../preparePhoto'

const colors = {
  ink: '#000000',
  paper: '#ffffff',
  soft: '#eeeeee',
  main: '#0000ff',
  accent: '#00ff00',
}

describe('drawPattern', () => {
  it('gives the same picture for the same seed and another one for another seed', () => {
    expect(patternSvg(1, colors)).toBe(patternSvg(1, colors))
    expect(patternSvg(1, colors)).not.toBe(patternSvg(2, colors))
  })

  it('always has the main colour and stays inside the picture', () => {
    for (let seed = 0; seed < 300; seed++) {
      const svg = patternSvg(seed, colors)
      expect(svg).toContain(colors.main)
      expect(svg).not.toMatch(/NaN|undefined|(width|height)="-/)
    }
  })

  it('is a 1800×1200 PNG', async () => {
    const { format, width, height } = await sharp(await drawPattern(1, colors)).metadata()
    expect({ format, width, height }).toEqual({ format: 'png', width: 1800, height: 1200 })
  })
})

describe('preparePhoto', () => {
  const photo = (width: number, height: number) =>
    sharp({ create: { width, height, channels: 3, background: '#888888' } }).jpeg()

  it('crops to 3:2 without enlarging', async () => {
    const size = async (input: Buffer) => {
      const { width, height } = await sharp(await preparePhoto(input)).metadata()
      return [width, height]
    }
    expect(await size(await photo(4000, 3000).toBuffer())).toEqual([1800, 1200])
    expect(await size(await photo(1280, 960).toBuffer())).toEqual([1280, 853])
  })

  it('turns the picture upright and removes what the camera wrote', async () => {
    const lying = await photo(3000, 1000)
      .withExif({ IFD0: { Make: 'Phone' }, IFD3: { GPSLatitude: '37/1 59/1 0/1' } })
      .withMetadata({ orientation: 6 })
      .toBuffer()
    const { width, height, exif, orientation } = await sharp(await preparePhoto(lying)).metadata()
    expect([width, height]).toEqual([1000, 667])
    expect(exif).toBeUndefined()
    expect(orientation).toBeUndefined()
  })

  it('explains why a file cannot be used', async () => {
    await expect(preparePhoto(await photo(400, 300).toBuffer())).rejects.toThrow('400 pixels')
    await expect(preparePhoto(Buffer.from('not a photo'))).rejects.toThrow('could not be read')
  })
})
