type ImageMime = 'image/jpeg' | 'image/png' | 'image/webp'

export interface PreparedPhoto {
  original: Blob
  thumbnail: Blob
  preview: Blob
  mime: ImageMime
  capturedAt: string | null
}

async function identify(file: File): Promise<ImageMime> {
  if (file.size > 50_000_000) throw new Error('O arquivo ultrapassa o limite de 50 MB.')
  const signature = new Uint8Array(await file.slice(0, 12).arrayBuffer())
  const startsWith = (bytes: number[], offset = 0) => bytes.every((byte, index) => signature[offset + index] === byte)
  if (startsWith([0xff, 0xd8, 0xff])) return 'image/jpeg'
  if (startsWith([137, 80, 78, 71, 13, 10, 26, 10])) return 'image/png'
  if (startsWith([82, 73, 70, 70]) && startsWith([87, 69, 66, 80], 8)) return 'image/webp'
  throw new Error('Escolha uma imagem JPG, PNG ou WebP.')
}

// exifr reads TIFF, JPEG and PNG. A WebP file wraps the same TIFF data in a RIFF chunk.
async function readWebp(file: File): Promise<{ exif: Blob; image: Blob } | null> {
  const bytes = new Uint8Array(await file.arrayBuffer())
  const view = new DataView(bytes.buffer)
  let flags = -1
  for (let start = 12; start + 8 <= bytes.length;) {
    const size = view.getUint32(start + 4, true)
    const content = start + 8
    if (size > bytes.length - content) return null
    if (view.getUint32(start) === 0x56503858 && size >= 10) flags = content // VP8X
    if (view.getUint32(start) === 0x45584946) {
      const preamble = size >= 6 && view.getUint32(content) === 0x45786966 && view.getUint16(content + 4) === 0
      const exif = file.slice(content + (preamble ? 6 : 0), content + size)
      // Browsers disagree on WebP orientation. Hide the EXIF chunk in the decode copy,
      // then apply its orientation once while drawing. Keep the original bytes for download.
      const prefix = flags === -1 ? [file.slice(0, start)] :
        [file.slice(0, flags), Uint8Array.of(bytes[flags] & ~0x08), file.slice(flags + 1, start)]
      const image = new Blob([...prefix, 'JUNK', file.slice(start + 4)], { type: 'image/webp' })
      return { exif, image }
    }
    start = content + size + size % 2
  }
  return null
}

function captureDate(value: unknown, offset: unknown): string | null {
  if (typeof value !== 'string') return null
  const parts = /^(\d{4}):(\d{2}):(\d{2}) (\d{2}):(\d{2}):(\d{2})$/.exec(value)
  if (!parts) return null
  const [, year, month, day, hour, minute, second] = parts
  const wallTime = `${year}-${month}-${day}T${hour}:${minute}:${second}`
  // Date normalizes entries like February 31; reject malformed camera metadata.
  const utc = new Date(wallTime + 'Z')
  if (!Number.isFinite(utc.getTime()) || !utc.toISOString().startsWith(wallTime)) return null
  if (offset != null && (typeof offset !== 'string' || !/^[+-](?:(?:0\d|1[0-3]):[0-5]\d|14:00)$/.test(offset))) return null
  // Without an offset the camera records local wall time on the importing device.
  const instant = new Date(wallTime + (offset ?? ''))
  return Number.isFinite(instant.getTime()) ? instant.toISOString() : null
}

async function readExif(input?: Blob) {
  if (input) {
    try {
      const { parse } = await import('exifr')
      const fields = await parse(input, {
        pick: ['Orientation', 'DateTimeOriginal', 'OffsetTimeOriginal'], translateValues: false, reviveValues: false,
      })
      const value = fields?.Orientation
      return {
        orientation: Number.isInteger(value) && value >= 1 && value <= 8 ? Number(value) : 1,
        capturedAt: captureDate(fields?.DateTimeOriginal, fields?.OffsetTimeOriginal),
      }
    } catch {
      // Metadata is optional even when the photograph itself is valid.
    }
  }
  return { orientation: 1, capturedAt: null }
}

async function rendition(image: HTMLImageElement, maxSide: number, quality: number, orientation: number): Promise<Blob> {
  const scale = Math.min(1, maxSide / Math.max(image.naturalWidth, image.naturalHeight))
  const canvas = document.createElement('canvas')
  const width = Math.max(1, Math.round(image.naturalWidth * scale))
  const height = Math.max(1, Math.round(image.naturalHeight * scale))
  canvas.width = orientation >= 5 ? height : width
  canvas.height = orientation >= 5 ? width : height
  const context = canvas.getContext('2d')
  if (!context) throw new Error('O navegador não conseguiu preparar a imagem.')
  try {
    context.imageSmoothingQuality = 'high'
    const poses: Record<number, [number, number, number, number, number, number]> = {
      2: [-1, 0, 0, 1, width, 0], 3: [-1, 0, 0, -1, width, height], 4: [1, 0, 0, -1, 0, height],
      5: [0, 1, 1, 0, 0, 0], 6: [0, 1, -1, 0, height, 0],
      7: [0, -1, -1, 0, height, width], 8: [0, -1, 1, 0, 0, width],
    }
    if (poses[orientation]) context.setTransform(...poses[orientation])
    context.drawImage(image, 0, 0, width, height)
    const result = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/webp', quality))
    if (result?.type !== 'image/webp') throw new Error('O navegador não conseguiu gerar a versão WebP.')
    return result
  } finally {
    // Release backing surfaces before decoding the next full-resolution picture in a batch.
    canvas.width = canvas.height = 0
  }
}

async function withDecodedPhoto<T>(
  file: File,
  render: (image: HTMLImageElement, orientation: number, source: Pick<PreparedPhoto, 'original' | 'mime' | 'capturedAt'>) => Promise<T>,
): Promise<T> {
  const mime = await identify(file)
  const original = file.slice(0, file.size, mime)
  const webp = mime === 'image/webp' ? await readWebp(file) : null
  const { capturedAt, orientation } = await readExif(mime === 'image/webp' ? webp?.exif : original)
  const drawOrientation = webp ? orientation : 1
  const url = URL.createObjectURL(webp?.image ?? original)
  const image = new Image()
  try {
    image.src = url
    try {
      await image.decode()
    } catch {
      throw new Error('Não foi possível abrir esta imagem. Confira se o arquivo está íntegro.')
    }
    if (!image.naturalWidth || !image.naturalHeight) throw new Error('A imagem não tem dimensões válidas.')
    return await render(image, drawOrientation, { original, mime, capturedAt })
  } finally {
    image.removeAttribute('src')
    URL.revokeObjectURL(url)
  }
}

// Reuse the small local preview at upload time. Removing the File also releases its cache entry.
const thumbnails = new WeakMap<File, Blob>()

export async function selectionPreview(file: File): Promise<Blob> {
  const thumbnail = await withDecodedPhoto(file, (image, orientation) => rendition(image, 768, 0.82, orientation))
  thumbnails.set(file, thumbnail)
  return thumbnail
}

export async function preparePhoto(file: File): Promise<PreparedPhoto> {
  return withDecodedPhoto(file, async (image, orientation, source) => {
    const thumbnail = thumbnails.get(file) ?? await rendition(image, 768, 0.82, orientation)
    const preview = await rendition(image, 2560, 0.9, orientation)
    return { ...source, thumbnail, preview }
  })
}
