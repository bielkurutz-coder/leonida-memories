import { useLayoutEffect, useRef, useState } from 'react'
import type { CSSProperties, KeyboardEvent as ReactKeyboardEvent, ReactNode } from 'react'
import type { Photo } from './model'
import './viewer.css'

interface ViewerProps {
  photos: Photo[]
  photoId: string
  folderName: string
  origin: HTMLElement | null
  onChange: (id: string) => void
  onClose: () => void
  ownerActions: ReactNode
}

// CSS linear() can represent the measured fifth-power ease without loading an animation library.
const powerInOut = 'linear(' + Array.from({ length: 61 }, (_, index) => {
  const t = index / 60
  return (t < 0.5 ? 16 * t ** 5 : 1 - ((2 - 2 * t) ** 5) / 2).toFixed(7)
}).join(',') + ')'

function Icon({ name }: { name: 'close' | 'previous' | 'next' | 'download' }) {
  const paths = {
    close: 'M6 6l12 12M18 6 6 18',
    previous: 'm14.5 5-7 7 7 7',
    next: 'm9.5 5 7 7-7 7',
    download: 'M12 2v14m-6-6 6 6 6-6M4 21h16',
  }
  return <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor"
    strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d={paths[name]} /></svg>
}

function initialRatio(origin: HTMLElement | null) {
  const thumbnail = origin instanceof HTMLImageElement ? origin : origin?.querySelector('img')
  return thumbnail?.naturalHeight ? thumbnail.naturalWidth / thumbnail.naturalHeight : 16 / 9
}

export default function Viewer({ photos, photoId, folderName, origin, onChange, onClose, ownerActions }: ViewerProps) {
  const dialog = useRef<HTMLDivElement>(null)
  const picture = useRef<HTMLImageElement>(null)
  const [ratio, setRatio] = useState(() => initialRatio(origin))
  const [downloadState, setDownloadState] = useState<'idle' | 'busy' | 'error'>('idle')
  const downloadRequest = useRef<AbortController | null>(null)
  const index = photos.findIndex(photo => photo.id === photoId)
  const photo = photos[index]

  useLayoutEffect(() => {
    const root = dialog.current
    const image = picture.current
    if (!root || !image) return
    const originalOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    root.focus({ preventScroll: true })
    const animations: Animation[] = []
    const thumbnail = origin?.querySelector<HTMLElement>('[data-photo-frame]') ?? origin
    const originalVisibility = thumbnail?.style.visibility ?? ''
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (!reduced) {
      // Approximate the reference's measured delay between the tap and the first animated frame.
      const entryDelay = window.matchMedia('(max-width: 767.98px)').matches ? 58 : 35
      const timing: KeyframeAnimationOptions = { duration: 600, delay: entryDelay, easing: powerInOut, fill: 'backwards' }
      const shade = root.querySelector<HTMLElement>('.viewer-shade')
      if (shade) animations.push(shade.animate([{ opacity: 0 }, { opacity: 1 }], timing))
      if (thumbnail) {
        const start = thumbnail.getBoundingClientRect()
        const end = image.getBoundingClientRect()
        if (start.width && start.height && end.width && end.height) {
          // Cards contain the complete photo. The first frame must preserve their letterboxing.
          const scale = Math.min(start.width / end.width, start.height / end.height)
          const dx = start.left + (start.width - end.width * scale) / 2 - end.left
          const dy = start.top + (start.height - end.height * scale) / 2 - end.top
          const fillsCard = Math.abs(start.width - end.width * scale) < 1 && Math.abs(start.height - end.height * scale) < 1
          const radius = fillsCard && origin ? (parseFloat(getComputedStyle(origin).borderTopLeftRadius) || 0) / scale : 0
          const expand = image.animate([
            { transform: `translate(${dx}px,${dy}px) scale(${scale})`, borderRadius: `${radius}px ${radius}px 0 0` },
            { transform: 'none', borderRadius: '0' },
          ], timing)
          expand.id = 'viewer-image-open'
          animations.push(expand)
          thumbnail.style.visibility = 'hidden'
        }
      }
      root.querySelectorAll<HTMLElement>('[data-viewer-chrome]').forEach(control => {
        const reveal = control.animate([{ opacity: 0 }, { opacity: 1 }], { ...timing, delay: entryDelay + 198 })
        reveal.id = 'viewer-controls-open'
        animations.push(reveal)
      })
    }
    return () => {
      animations.forEach(animation => animation.cancel())
      if (thumbnail) thumbnail.style.visibility = originalVisibility
      document.body.style.overflow = originalOverflow
      if (origin?.isConnected) origin.focus({ preventScroll: true })
    }
  }, [origin])

  useLayoutEffect(() => {
    setDownloadState('idle')
    return () => downloadRequest.current?.abort()
  }, [photoId])

  if (!photo) return null

  function step(direction: number) {
    const next = photos[index + direction]
    if (next) onChange(next.id)
  }

  function keyDown(event: ReactKeyboardEvent<HTMLDivElement>) {
    if (event.defaultPrevented || document.querySelector('[data-management-layer]') || event.altKey || event.metaKey || event.ctrlKey) return
    const target = event.target as HTMLElement
    if (target.closest('input,textarea,select,[contenteditable="true"],[role="menu"]')) return
    if (target.closest('[role="dialog"]') !== dialog.current) return
    if (event.key === 'Escape') {
      event.preventDefault()
      onClose()
    } else if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      event.preventDefault()
      step(event.key === 'ArrowLeft' ? -1 : 1)
    } else if (event.key === 'Tab') {
      const focusable = Array.from(event.currentTarget.querySelectorAll<HTMLElement>(
        'button:not([disabled]),a[href],input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])',
      )).filter(element => element.getClientRects().length && getComputedStyle(element).visibility === 'visible')
      const first = focusable[0]
      const last = focusable[focusable.length - 1]
      if (event.shiftKey && (target === first || target === dialog.current)) {
        event.preventDefault()
        last?.focus()
      } else if (!event.shiftKey && target === last) {
        event.preventDefault()
        first?.focus()
      }
    }
  }

  async function downloadOriginal() {
    if (downloadState === 'busy') return
    const request = new AbortController()
    downloadRequest.current = request
    setDownloadState('busy')
    try {
      const response = await fetch(photo.original, { signal: request.signal })
      if (!response.ok) throw new Error('Original unavailable')
      const blob = await response.blob()
      if (request.signal.aborted) return
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = blob.type.startsWith('image/svg+xml') && !photo.name.toLowerCase().endsWith('.svg')
        ? photo.name.replace(/\.[a-z0-9]+$/i, '') + '.svg' : photo.name
      document.body.appendChild(link)
      link.click()
      link.remove()
      window.setTimeout(() => URL.revokeObjectURL(url), 1000)
      setDownloadState('idle')
    } catch {
      if (!request.signal.aborted) setDownloadState('error')
    }
  }

  function arrow(direction: -1 | 1) {
    const previous = direction === -1
    return <button type="button" className="viewer-arrow" aria-label={previous ? 'Foto anterior' : 'Próxima foto'}
      aria-disabled={previous ? index === 0 : index === photos.length - 1} onClick={() => step(direction)}>
      <Icon name={previous ? 'previous' : 'next'} />
    </button>
  }

  function photoTitle() {
    return <div className="viewer-title">
      <div className="viewer-breadcrumb"><span>{folderName}</span><i aria-hidden="true">/</i><strong>{photo.name}</strong></div>
      {photo.caption && <p>{photo.caption}</p>}
    </div>
  }

  return <div ref={dialog} className="album-viewer" data-testid="viewer" role="dialog" aria-modal="true"
    aria-label={`Visualizador de fotos · ${folderName}`} tabIndex={-1} onKeyDown={keyDown}>
    <div className="viewer-shade" />
    <div className="viewer-stage" style={{ '--viewer-ratio': ratio } as CSSProperties}>
      <img ref={picture} data-testid="viewer-image" className="viewer-image" draggable={false} src={photo.src}
        alt={photo.caption || photo.name} onLoad={event => {
          const { naturalWidth, naturalHeight } = event.currentTarget
          if (naturalHeight) setRatio(naturalWidth / naturalHeight)
        }} />
    </div>
    <div className="viewer-mobile-heading" data-viewer-chrome>{photoTitle()}</div>
    <div className="viewer-top-actions" data-viewer-chrome>
      {ownerActions}
      <button type="button" className="viewer-close" aria-label="Fechar visualizador" onClick={onClose}><Icon name="close" /></button>
    </div>
    <div className="viewer-mobile-arrows" data-viewer-chrome>{arrow(-1)}{arrow(1)}</div>
    <div className="viewer-bar" data-viewer-chrome>
      <div className="viewer-desktop-arrows">{arrow(-1)}{arrow(1)}</div>
      <div className="viewer-desktop-heading">{photoTitle()}</div>
      <button className="viewer-download" type="button" aria-disabled={downloadState === 'busy'} onClick={downloadOriginal}>
        {downloadState === 'busy' ? 'Baixando…' : 'Baixar original'}<Icon name="download" />
      </button>
      {downloadState === 'error' && <span role="alert" className="viewer-download-error">Falha ao baixar. Tente novamente.</span>}
    </div>
    <span className="viewer-announcement" aria-live="polite" aria-atomic="true">{photo.name} · {index + 1} de {photos.length}</span>
  </div>
}
