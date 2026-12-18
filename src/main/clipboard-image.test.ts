import { describe, expect, it } from 'vitest'
import type { NativeImage } from 'electron'
import { CLIPBOARD_IMAGE_BYTES_MAX, clipboardImageBytes, previewOf } from './clipboard-image'

function item(types: Record<string, Blob | string>) {
  return {
    types: Object.keys(types),
    getType: (type: string) => Promise.resolve(types[type])
  }
}

describe('clipboardImageBytes', () => {
  it('reads the PNG of the first picture', async () => {
    const png = new Blob([new Uint8Array([1, 2, 3])], { type: 'image/png' })
    const bytes = await clipboardImageBytes(() =>
      Promise.resolve([item({ 'text/plain': 'hi' }), item({ 'image/jpeg': png, 'image/png': png })])
    )
    expect(bytes ? Array.from(bytes) : null).toEqual([1, 2, 3])
  })

  it('finds nothing when the clipboard holds only text', async () => {
    expect(
      await clipboardImageBytes(() => Promise.resolve([item({ 'text/plain': 'hi' })]))
    ).toBeNull()
  })

  it('skips a picture that is too big or empty', async () => {
    const big = new Blob([new Uint8Array(CLIPBOARD_IMAGE_BYTES_MAX + 1)], { type: 'image/png' })
    expect(
      await clipboardImageBytes(() => Promise.resolve([item({ 'image/png': big })]))
    ).toBeNull()
    const empty = new Blob([], { type: 'image/png' })
    expect(
      await clipboardImageBytes(() => Promise.resolve([item({ 'image/png': empty })]))
    ).toBeNull()
  })

  it('finds nothing when the clipboard cannot be read', async () => {
    expect(await clipboardImageBytes(() => Promise.reject(new Error('no access')))).toBeNull()
  })
})

function fakeImage(width: number, height: number): NativeImage {
  const image = {
    isEmpty: () => width === 0 && height === 0,
    getSize: () => ({ width, height }),
    resize: (size: { width: number; height: number }) => fakeImage(size.width, size.height),
    toDataURL: () => `data:image/png;base64,${String(width)}x${String(height)}`
  }
  return image as unknown as NativeImage
}

describe('previewOf', () => {
  it('scales a big picture down to the preview size, keeping its shape', () => {
    expect(previewOf(fakeImage(2880, 1800))).toEqual({
      dataUrl: 'data:image/png;base64,720x450',
      width: 720,
      height: 450
    })
  })

  it('keeps a small picture as it is', () => {
    expect(previewOf(fakeImage(200, 100))?.width).toBe(200)
  })

  it('has no preview for an empty picture', () => {
    expect(previewOf(fakeImage(0, 0))).toBeNull()
  })
})
