import { describe, expect, it } from 'vitest'
import { IMAGES_MAX, imageTags, PastedImages, previewBox, TAG_WAIT_MS } from './pasted-images'

const row = (text: string): string[] => Array.from(text)
const picture = (name: string) => ({ dataUrl: `data:${name}`, width: 400, height: 200 })

describe('imageTags', () => {
  it('finds each image tag and the cells it covers', () => {
    expect(imageTags(row('❯ [Image #1] look at [Image #12]'))).toEqual([
      { n: 1, start: 2, end: 12 },
      { n: 12, start: 21, end: 32 }
    ])
  })

  it('counts a wide character as the cells it takes', () => {
    const cells: (string | undefined)[] = ['你', undefined, ' ', ...row('[Image #3]')]
    expect(imageTags(cells)).toEqual([{ n: 3, start: 3, end: 13 }])
  })

  it('ignores pasted text tags', () => {
    expect(imageTags(row('[Pasted text #1 +29 lines]'))).toEqual([])
  })
})

describe('PastedImages', () => {
  it('gives the picture the first tag that shows up after the paste', () => {
    const images = new PastedImages()
    images.pasted(picture('a'), new Set([1]), 0)
    expect(images.saw([1], 10)).toBe(false)
    expect(images.saw([1, 2], 20)).toBe(true)
    expect(images.get(2)?.dataUrl).toBe('data:a')
    expect(images.get(1)).toBeUndefined()
    expect(images.isWaiting(30)).toBe(false)
  })

  it('stops waiting when no tag shows in time', () => {
    const images = new PastedImages()
    images.pasted(picture('a'), new Set(), 0)
    expect(images.saw([1], TAG_WAIT_MS + 1)).toBe(false)
    expect(images.get(1)).toBeUndefined()
  })

  it('lets a number used again take the newer picture', () => {
    const images = new PastedImages()
    images.pasted(picture('old'), new Set(), 0)
    images.saw([1], 1)
    images.pasted(picture('new'), new Set(), 2)
    images.saw([1], 3)
    expect(images.get(1)?.dataUrl).toBe('data:new')
  })

  it('keeps only the newest pictures', () => {
    const images = new PastedImages()
    for (let n = 1; n <= IMAGES_MAX + 2; n++) {
      images.pasted(picture(String(n)), new Set(), n)
      images.saw([n], n)
    }
    expect(images.get(1)).toBeUndefined()
    expect(images.get(2)).toBeUndefined()
    expect(images.get(IMAGES_MAX + 2)?.dataUrl).toBe(`data:${String(IMAGES_MAX + 2)}`)
  })
})

describe('previewBox', () => {
  const screen = { width: 1200, height: 800 }

  it('shows the picture above the pointer, scaled to fit', () => {
    expect(previewBox({ width: 720, height: 450 }, { x: 600, y: 600 }, screen)).toEqual({
      left: 420,
      top: 359,
      width: 360,
      height: 225
    })
  })

  it('goes below the pointer near the top and stays inside the window', () => {
    const box = previewBox({ width: 720, height: 480 }, { x: 1190, y: 40 }, screen)
    expect(box.top).toBe(56)
    expect(box.left + box.width).toBeLessThanOrEqual(screen.width - 8)
  })
})
