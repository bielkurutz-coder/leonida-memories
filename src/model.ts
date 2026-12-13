export interface Folder {
  id: string
  name: string
  slot: number | null
  featuredId: string | null
}

export interface Photo {
  id: string
  folderId: string
  name: string
  caption: string
  addedAt: string
  capturedAt: string | null
  src: string
  thumbnail?: string
  original: string
  manualPosition: number | null
}

export interface Album { folders: Folder[]; photos: Photo[] }
export type Sort = 'manual' | 'capture' | 'added' | 'name'
export type Command =
  | { type: 'create'; id: string; name: string }
  | { type: 'rename'; id: string; name: string }
  | { type: 'move'; ids: string[]; to: string }
  | { type: 'removePhotos'; ids: string[] }
  | { type: 'feature'; folderId: string; id: string | null }
  | { type: 'order'; folderId: string; ids: string[] | null; expectedIds: string[] }
  | { type: 'caption'; id: string; caption: string }
  | { type: 'removeFolder'; id: string; to?: string; newFolderName?: string }

export function coverPhoto(folder: Folder, photos: Photo[]): Photo | undefined {
  const contents = photos.filter(photo => photo.folderId === folder.id)
  const featured = contents.find(photo => photo.id === folder.featuredId)
  if (featured) return featured
  return contents.reduce<Photo | undefined>((latest, photo) => {
    if (!latest) return photo
    const difference = Date.parse(photo.addedAt) - Date.parse(latest.addedAt)
    return difference > 0 || (difference === 0 && photo.id > latest.id) ? photo : latest
  }, undefined)
}

export function sortPhotos(photos: Photo[], sort: Sort): Photo[] {
  const timestamp = (photo: Photo) => {
    if ((sort === 'capture' || sort === 'manual') && photo.capturedAt) {
      const captureTime = Date.parse(photo.capturedAt)
      if (Number.isFinite(captureTime)) return captureTime
    }
    return Date.parse(photo.addedAt)
  }
  return [...photos].sort((a, b) => {
    // Later uploads and transfers follow the saved sequence without changing it.
    if (sort === 'manual' && a.manualPosition !== b.manualPosition) {
      return (a.manualPosition ?? Infinity) - (b.manualPosition ?? Infinity)
    }
    const byDate = sort === 'name' ? 0 : timestamp(b) - timestamp(a)
    return byDate || a.name.localeCompare(b.name, 'pt-BR', { numeric: true }) || a.id.localeCompare(b.id)
  })
}
