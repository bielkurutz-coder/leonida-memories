import { useEffect, useRef, type ReactNode } from 'react'
import { coverPhoto, type Folder, type Photo } from './model'
import './home.css'

interface HomeProps {
  folders: Folder[]
  photos: Photo[]
  onFolder: (id: string) => void
  manager: ReactNode
}

export default function Home({ folders, photos, onFolder, manager }: HomeProps) {
  const cards = folders.map(folder => ({
    folder,
    cover: coverPhoto(folder, photos),
    count: photos.filter(photo => photo.folderId === folder.id).length,
  }))
  const featured = cards.filter(card => card.folder.slot !== null)
    .sort((a, b) => a.folder.slot! - b.folder.slot!)

  const landscape = featured.find(card => card.folder.slot === 3 && card.cover) ?? featured.find(card => card.cover)
  const scene = useRef<HTMLElement>(null)
  const foldersHeading = useRef<HTMLHeadingElement>(null)

  useEffect(() => {
    const track = scene.current
    if (!track) return
    const stage = track.querySelector<HTMLElement>('.album-stage')
    const poster = track.querySelector<HTMLElement>('.album-poster-position')
    const panel = track.querySelector<HTMLElement>('[data-scene-source="true"]')
    const picture = panel?.querySelector<HTMLElement>('.album-panel-picture')
    const mask = panel?.querySelector<HTMLElement>('.album-panel-clip')
    const overlay = track.querySelector<HTMLElement>('.album-immersion')
    const image = overlay?.querySelector<HTMLImageElement>('img')
    if (!stage || !poster) return

    let pending = 0
    let previous = -1
    let travel = 0
    let width = 0
    let height = 0
    let startImage = [0, 0, 0, 0]
    let from: number[][] = []
    let to: number[][] = []

    const paint = () => {
      pending = 0
      const progress = Math.min(1, Math.max(0, travel ? -track.getBoundingClientRect().top / travel : 0))
      if (previous === progress) return
      previous = progress
      const value = progress.toFixed(4)
      track.style.setProperty('--album-scroll', value)
      track.dataset.progress = value
      if (!overlay || !image) return

      // Continue the exact crop, including its angled edges, from the poster into the full frame.
      const phase = Math.min(1, Math.max(0, (progress - .025) / .475))
      const expansion = phase * phase * (3 - 2 * phase)
      const mix = (initial: number, final: number) => initial + (final - initial) * expansion
      const points = from.map(([x, y], i) => `${mix(x, to[i][0]).toFixed(2)}px ${mix(y, to[i][1]).toFixed(2)}px`)
      overlay.style.clipPath = phase === 1 ? 'inset(0)' : `polygon(${points.join(',')})`
      overlay.dataset.sceneFilled = phase === 1 ? 'true' : 'false'
      image.style.left = `${mix(startImage[0], 0)}px`
      image.style.top = `${mix(startImage[1], 0)}px`
      image.style.width = `${mix(startImage[2], width)}px`
      image.style.height = `${mix(startImage[3], height)}px`
    }
    const schedule = () => { if (!pending) pending = requestAnimationFrame(paint) }
    const measure = () => {
      width = stage.clientWidth
      height = stage.clientHeight
      travel = Math.max(0, track.offsetHeight - height)
      if (mask && picture) {
        const rectangle = [[0, 0], [100, 0], [100, 100], [0, 100]]
        const shape = getComputedStyle(mask).clipPath
        const vertices = shape.startsWith('polygon(')
          ? shape.slice(8, -1).split(',').map(vertex => vertex.trim().split(/\s+/).map(parseFloat))
          : rectangle
        // Five-vertex shards retain an intermediate vertex on the final top edge.
        const corners = vertices.length === 5 ? [[0, 0], [37, 0], ...rectangle.slice(1)] : rectangle
        from = vertices.map(([x, y]) => [poster.offsetLeft + poster.offsetWidth * x / 100, poster.offsetTop + poster.offsetHeight * y / 100])
        to = corners.map(([x, y]) => [width * x / 100, height * y / 100])
        startImage = [poster.offsetLeft + picture.offsetLeft, poster.offsetTop + picture.offsetTop, picture.offsetWidth, picture.offsetHeight]
      }
      previous = -1
      schedule()
    }
    const observer = new ResizeObserver(measure)
    observer.observe(track)
    observer.observe(stage)
    observer.observe(poster)
    measure()
    window.addEventListener('scroll', schedule, { passive: true })
    return () => {
      observer.disconnect()
      window.removeEventListener('scroll', schedule)
      cancelAnimationFrame(pending)
    }
  }, [landscape?.folder.id, landscape?.cover?.src, featured.length])

  function reachFolders() {
    const heading = foldersHeading.current
    if (!heading) return
    heading.focus({ preventScroll: true })
    heading.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' })
  }

  return (
    <main className="album-home" data-immersive={Boolean(landscape?.cover)} data-testid="album-home">
      <section className="album-cover" aria-labelledby="album-name" ref={scene} data-testid="cover-track"
        data-illustrated-marsh={landscape?.folder.slot === 3 && landscape.cover?.src.startsWith('data:image/svg+xml')}>
        <div className="album-stage" data-testid="cover-stage">
          <div className="album-poster-position">
            <div className={`album-poster album-poster--${featured.length}`} data-testid="cover-poster">
              <div className="album-poster-panels" aria-hidden="true">
                {featured.map(({ folder, cover }) => (
                  <div key={folder.id} className={`album-poster-panel album-color-${folder.slot}`} data-testid="cover-panel" data-folder-id={folder.id} data-scene-source={folder.id === landscape?.folder.id}>
                    <div className="album-panel-arrival">
                      <div className="album-panel-clip">
                        <div className="album-panel-picture">
                          {cover && <img src={cover.src} alt="" decoding="async" />}
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
              <div className="album-emblem">
                {featured.length > 0 && (
                  <svg className="album-emblem-mark" viewBox="0 0 240 204" fill="none" aria-hidden="true" focusable="false">
                    <defs>
                      <linearGradient id="album-enamel" x1="126" y1="6" x2="126" y2="196" gradientUnits="userSpaceOnUse">
                        <stop stopColor="#7a71ce"/><stop offset=".36" stopColor="#c78abf"/><stop offset=".73" stopColor="#ffac9e"/><stop offset="1" stopColor="#f6cf88"/>
                      </linearGradient>
                      <clipPath id="album-monogram-cut"><path d="M16 192 45 12h33l48 72 61-72h40l-25 180h-47l12-90-47 54-35-55-15 91Z"/></clipPath>
                    </defs>
                    <path d="M16 192 45 12h33l48 72 61-72h40l-25 180h-47l12-90-47 54-35-55-15 91Z" stroke="#171322" strokeWidth="9" strokeLinejoin="round" fill="url(#album-enamel)"/>
                    <path d="M16 192 45 12h33l48 72 61-72h40l-25 180h-47l12-90-47 54-35-55-15 91Z" stroke="#f7d6c9" strokeWidth="1.6"/>
                    <g clipPath="url(#album-monogram-cut)" stroke="#f9d9b1" strokeWidth="1.4" opacity=".56"><path d="M0 151h240M0 162h240M0 171h240M0 178h240M0 184h240"/></g>
                  </svg>
                )}
                <h1 id="album-name" className="album-title" data-testid="cover-title">
                  <span>Leonida</span>{' '}<span>Memories</span>
                </h1>
              </div>
            </div>
          </div>
          {landscape?.cover && (
            <div className="album-immersion" data-testid="immersive-scene" aria-hidden="true">
              <img src={landscape.cover.src} alt="" decoding="async" data-testid="immersive-photo" />
            </div>
          )}
          <div className="album-cue">
            <button type="button" className="album-cover-next" aria-label="Ir para as pastas" aria-controls="album-folders" data-testid="cover-next" onClick={reachFolders}>
              <svg viewBox="0 0 32 20" fill="none" aria-hidden="true"><path d="m4 5 12 9L28 5" stroke="currentColor" strokeWidth="3.5" strokeLinecap="square"/></svg>
            </button>
          </div>
        </div>
      </section>

      <section id="album-folders" className="album-folders" aria-labelledby="album-folder-heading" data-testid="home-folders">
        <div className="album-folders-heading">
          <h2 id="album-folder-heading" ref={foldersHeading} tabIndex={-1}>Pastas</h2>
          {manager}
        </div>
        {cards.length ? (
          <ul className="album-folder-list">
            {cards.map(({ folder, cover, count }) => (
              <li key={folder.id}>
                <button
                  type="button"
                  className="album-folder-card"
                  data-folder-id={folder.id}
                  data-testid="folder-card"
                  onClick={() => onFolder(folder.id)}
                  aria-label={`${folder.name}, ${count} ${count === 1 ? 'foto' : 'fotos'}`}
                >
                  <span className={`album-folder-image album-color-${folder.slot ?? 'empty'}`}>
                    {cover && <img src={cover.thumbnail || cover.src} alt="" loading="lazy" decoding="async" />}
                  </span>
                  <span className="album-folder-caption">
                    <strong>{folder.name}</strong>
                    <span>{count} {count === 1 ? 'foto' : 'fotos'}</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        ) : <p className="album-folders-empty">Nenhuma pasta no álbum.</p>}
      </section>
    </main>
  )
}
