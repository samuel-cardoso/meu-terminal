import type { NativeImage } from 'electron'
import type { ClipboardImage } from '@shared/ipc'

/** A clipboard picture bigger than this is not previewed. */
export const CLIPBOARD_IMAGE_BYTES_MAX = 50 * 1024 * 1024

/** The bytes of the first picture on the clipboard, or null when there is none. */
export async function clipboardImageBytes(
  read: () => Promise<{ types: readonly string[]; getType: (type: string) => Promise<unknown> }[]>
): Promise<Buffer | null> {
  try {
    for (const item of await read()) {
      const type =
        item.types.find((name) => name === 'image/png') ??
        item.types.find((name) => name.startsWith('image/'))
      if (!type) continue
      const blob = await item.getType(type)
      if (!(blob instanceof Blob) || blob.size === 0 || blob.size > CLIPBOARD_IMAGE_BYTES_MAX) {
        return null
      }
      return Buffer.from(await blob.arrayBuffer())
    }
  } catch {
    // An unreadable clipboard just means no preview.
  }
  return null
}

/** The largest preview kept, in pixels: twice the size it is shown at. */
export const PREVIEW_MAX = { width: 720, height: 480 }

/** Scales a picture down to fit the preview, or null when there is none. */
export function previewOf(image: NativeImage): ClipboardImage | null {
  if (image.isEmpty()) return null
  const { width, height } = image.getSize()
  if (width === 0 || height === 0) return null
  const scale = Math.min(1, PREVIEW_MAX.width / width, PREVIEW_MAX.height / height)
  const small =
    scale < 1
      ? image.resize({
          width: Math.max(1, Math.round(width * scale)),
          height: Math.max(1, Math.round(height * scale)),
          quality: 'good'
        })
      : image
  const size = small.getSize()
  return { dataUrl: small.toDataURL(), width: size.width, height: size.height }
}
