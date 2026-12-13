import type { ReactNode } from 'react'
import type { Folder, Photo, Sort } from './model'
import './gallery.css'

interface GalleryProps {
  folder: Folder
  photos: Photo[]
  onOpen: (id: string, element: HTMLElement) => void
  manager: ReactNode
  orderEditor: ReactNode
  hasManualOrder: boolean
  selecting: boolean
  selected: Set<string>
  onSelect: (id: string) => void
  sort: Sort
  onSort: (sort: Sort) => void
  selectionBar: ReactNode
}

const dateFormat = new Intl.DateTimeFormat('pt-BR', { day: 'numeric', month: 'short', year: 'numeric' })

function photoDetail(photo: Photo) {
  if (photo.caption?.trim()) return photo.caption
  const value = photo.capturedAt || photo.addedAt
  const date = new Date(value)
  return Number.isFinite(date.getTime()) ? dateFormat.format(date) : ''
}

export default function Gallery({ folder, photos, onOpen, manager, orderEditor, hasManualOrder, selecting, selected, onSelect, sort, onSort, selectionBar }: GalleryProps) {
  return (
    <main className="album-gallery" aria-labelledby="album-folder-title">
      <div className="album-gallery-inner">
        <div className="album-gallery-tools">
          <div className="album-gallery-heading">
            <h1 id="album-folder-title" tabIndex={-1}>{folder.name}</h1>
            <span className="album-photo-count" aria-label={`${photos.length} ${photos.length === 1 ? 'foto' : 'fotos'}`}>{photos.length}</span>
            {!orderEditor && manager}
          </div>
          {!orderEditor && <label className="album-sort">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" aria-hidden="true">
              <path d="M3.5 6h11M3.5 11h8M3.5 16h5M17.5 5v13m-3.5-3.5 3.5 3.5 3.5-3.5" />
            </svg>
            <span aria-hidden="true">Ordenar</span>
            <select aria-label="Ordenar fotos" value={sort} onChange={event => onSort(event.currentTarget.value as Sort)}>
              {hasManualOrder && <option value="manual">Ordem manual</option>}
              <option value="capture">Data de captura</option>
              <option value="added">Data de adição</option>
              <option value="name">Nome</option>
            </select>
          </label>}
        </div>
        {orderEditor || <>
          {selectionBar}
          {photos.length === 0 && <p className="album-empty">Esta pasta ainda está vazia.</p>}
          <div className="album-photo-grid" data-testid="gallery-grid">
            {photos.map(photo => {
              const checked = selected.has(photo.id)
              return (
                <button type="button" key={photo.id} className="album-photo-card" data-testid="photo-card" data-photo-id={photo.id}
                  aria-label={selecting ? `Selecionar ${photo.name}` : `Abrir ${photo.name}`}
                  aria-pressed={selecting ? checked : undefined}
                  onClick={event => { if (selecting) onSelect(photo.id); else onOpen(photo.id, event.currentTarget) }}>
                  <span className="album-photo-frame" data-photo-frame>
                    <img src={photo.thumbnail || photo.src} alt="" loading="lazy" decoding="async" />
                    {selecting && <span className="album-check" aria-hidden="true">{checked && (
                      <svg viewBox="0 0 16 16" stroke="currentColor" strokeWidth="2.4" fill="none"><path d="m3 8 3 3 7-7" /></svg>
                    )}</span>}
                  </span>
                  <span className="album-photo-text">
                    <span className="album-photo-name">{photo.name}</span>
                    <span className="album-photo-detail">{photoDetail(photo)}</span>
                  </span>
                </button>
              )
            })}
          </div>
        </>}
      </div>
    </main>
  )
}
