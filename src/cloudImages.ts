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
async function webpExif(file: File): Promise<Blob | null> {
  const bytes = new Uint8Array(await file.arrayBuffer())
  const view = new DataView(bytes.buffer)
  for (let start = 12; start + 8 <= bytes.length;) {
    const size = view.getUint32(start + 4, true)
    const content = start + 8
    if (size > bytes.length - content) return null
    if (view.getUint32(start) === 0x45584946) {
      const preamble = size >= 6 && view.getUint32(content) === 0x45786966 && view.getUint16(content + 4) === 0
      return file.slice(content + (preamble ? 6 : 0), content + size)
    }
    start = content + size + size % 2
  }
  return null
}

async function captureDate(file: File, mime: ImageMime): Promise<string | null> {
  try {
    const input = mime === 'image/webp' ? await webpExif(file) : file
    if (!input) return null
    const { parse } = await import('exifr')
    const fields = await parse(input, { pick: ['DateTimeOriginal', 'OffsetTimeOriginal'], reviveValues: false })
    const parts = /^(\d{4}):(\d{2}):(\d{2}) (\d{2}):(\d{2}):(\d{2})$/.exec(fields?.DateTimeOriginal)
    if (!parts) return null
    const [, year, month, day, hour, minute, second] = parts
    const date = `${year}-${month}-${day}`
    const wallTime = `${date}T${hour}:${minute}:${second}`
    // Date normalizes entries like February 31; reject malformed camera metadata.
    const utc = new Date(`${wallTime}Z`)
    if (!Number.isFinite(utc.getTime()) || !utc.toISOString().startsWith(wallTime)) return null
    const offset: unknown = fields.OffsetTimeOriginal
    if (offset != null && (typeof offset !== 'string' || !/^[+-](?:0\d|1[0-4]):[0-5]\d$/.test(offset))) return null
    // A camera without a timezone records a local wall time. Interpret it on the importing device.
    const instant = new Date(wallTime + (offset ?? ''))
    return Number.isFinite(instant.getTime()) ? instant.toISOString() : null
  } catch {
    return null
  }
}

async function rendition(image: HTMLImageElement, maxSide: number, quality: number): Promise<Blob> {
  const scale = Math.min(1, maxSide / Math.max(image.naturalWidth, image.naturalHeight))
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(image.naturalWidth * scale))
  canvas.height = Math.max(1, Math.round(image.naturalHeight * scale))
  const context = canvas.getContext('2d')
  if (!context) throw new Error('O navegador não conseguiu preparar a imagem.')
  try {
    context.imageSmoothingQuality = 'high'
    context.drawImage(image, 0, 0, canvas.width, canvas.height)
    const result = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/webp', quality))
    if (result?.type !== 'image/webp') throw new Error('O navegador não conseguiu gerar a versão WebP.')
    return result
  } finally {
    // Release backing surfaces before decoding the next full-resolution picture in a batch.
    canvas.width = canvas.height = 0
  }
}

export async function preparePhoto(file: File): Promise<PreparedPhoto> {
  const mime = await identify(file)
  const original = file.slice(0, file.size, mime)
  const url = URL.createObjectURL(original)
  try {
    const image = new Image()
    image.src = url
    try {
      await image.decode()
    } catch {
      throw new Error('Não foi possível abrir esta imagem. Confira se o arquivo está íntegro.')
    }
    if (!image.naturalWidth || !image.naturalHeight) throw new Error('A imagem não tem dimensões válidas.')
    const capturedAt = await captureDate(file, mime)
    const thumbnail = await rendition(image, 768, 0.82)
    const preview = await rendition(image, 2560, 0.9)
    return { original, mime, thumbnail, preview, capturedAt }
  } finally {
    URL.revokeObjectURL(url)
  }
}
