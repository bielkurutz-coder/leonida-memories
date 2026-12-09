import { artwork } from './artwork'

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
  original: string
}

export interface Album { folders: Folder[]; photos: Photo[] }
export type Sort = 'capture' | 'added' | 'name'
export type Command =
  | { type: 'create'; name: string }
  | { type: 'rename'; id: string; name: string }
  | { type: 'upload'; folderId: string; photos: Photo[] }
  | { type: 'move'; ids: string[]; to: string }
  | { type: 'removePhotos'; ids: string[] }
  | { type: 'feature'; folderId: string; id: string | null }
  | { type: 'caption'; id: string; caption: string }
  | { type: 'removeFolder'; id: string; to?: string; newFolderName?: string }

export function coverPhoto(folder: Folder, photos: Photo[]): Photo | undefined {
  const contents = photos.filter(photo => photo.folderId === folder.id)
  return contents.find(photo => photo.id === folder.featuredId) ??
    contents.reduce<Photo | undefined>((latest, photo) => !latest || photo.addedAt > latest.addedAt ? photo : latest, undefined)
}

export function sortPhotos(photos: Photo[], sort: Sort): Photo[] {
  return [...photos].sort((a, b) => {
    if (sort === 'name') return a.name.localeCompare(b.name, 'pt-BR', { numeric: true }) || a.id.localeCompare(b.id)
    const time = (photo: Photo) => sort === 'capture' ? photo.capturedAt || photo.addedAt : photo.addedAt
    return time(b).localeCompare(time(a)) || a.name.localeCompare(b.name, 'pt-BR', {numeric: true}) || a.id.localeCompare(b.id)
  })
}

export function createPreviewAlbum(): Album {
  const groups = [
    ['Jason and Lucia', 'jason-and-lucia', 9],
    ['Jason', 'jason', 4],
    ['Lucia', 'lucia', 6],
    ['World', 'world', 8],
  ] as const
  const names = ['Palm-Shadows', 'Canal-View', 'Evening-Tide', 'Open-Water', 'Seaside', 'Afterglow', 'Marsh-Light', 'Boardwalk', 'City-Lights', 'Causeway', 'Coastal-Road', 'Blue-Hour', 'Inlet', 'Low-Tide', 'First-Light', 'Distant-Shore']
  const photos: Photo[] = []
  const folders = groups.map(([name, id, count], slot) => {
    for (let i = 0; i < count; i++) {
      const index = i === 0 ? slot : (slot + i * 3) % names.length
      const time = new Date(Date.UTC(2026, 11, 8 - i, 16 - slot)).toISOString()
      const src = artwork(index)
      photos.push({ id: id + '-' + (i + 1), folderId: id, name: names[index] + '.svg', caption: '', addedAt: time, capturedAt: i % 3 === 2 ? null : time, src, original: src })
    }
    return { id, name, slot, featuredId: null }
  })
  return { folders, photos }
}

function makeFolder(name: string): Folder {
  return { id: crypto.randomUUID(), name: name.trim(), slot: null, featuredId: null }
}

export function updateAlbum(album: Album, command: Command): Album {
  const hasFolder = (id?: string) => album.folders.some(folder => folder.id === id)
  let { folders, photos } = album
  switch (command.type) {
    case 'create':
      if (command.name.trim()) folders = [...folders, makeFolder(command.name)]
      break
    case 'rename':
      if (command.name.trim()) folders = folders.map(folder => folder.id === command.id ? {...folder, name: command.name.trim()} : folder)
      break
    case 'upload': {
      if (!hasFolder(command.folderId)) return album
      const ids = new Set(photos.map(photo => photo.id))
      photos = [...photos, ...command.photos.filter(photo => !ids.has(photo.id) && photo.folderId === command.folderId)]
      break
    }
    case 'move': {
      if (!hasFolder(command.to)) return album
      const selected = new Set(command.ids)
      photos = photos.map(photo => selected.has(photo.id) ? {...photo, folderId: command.to} : photo)
      break
    }
    case 'removePhotos': {
      const selected = new Set(command.ids)
      photos = photos.filter(photo => !selected.has(photo.id))
      break
    }
    case 'feature':
      if (command.id && !photos.some(photo => photo.folderId === command.folderId && photo.id === command.id)) return album
      folders = folders.map(folder => folder.id === command.folderId ? {...folder, featuredId: command.id} : folder)
      break
    case 'caption':
      photos = photos.map(photo => photo.id === command.id ? {...photo, caption: command.caption.trim()} : photo)
      break
    case 'removeFolder': {
      if (!hasFolder(command.id)) return album
      const created = command.newFolderName?.trim() ? makeFolder(command.newFolderName) : null
      const destination = created?.id || command.to
      const occupied = photos.some(photo => photo.folderId === command.id)
      if (occupied && (!destination || destination === command.id || (!created && !hasFolder(destination)))) return album
      folders = folders.filter(folder => folder.id !== command.id)
      if (created) folders = [...folders, created]
      if (occupied && destination) photos = photos.map(photo => photo.folderId === command.id ? {...photo, folderId: destination} : photo)
      break
    }
  }
  folders = folders.map(folder => folder.featuredId && !photos.some(photo => photo.id === folder.featuredId && photo.folderId === folder.id)
    ? {...folder, featuredId: null} : folder)
  return { folders, photos }
}
