import { useEffect, useId, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import type { Photo } from './model'
import './photo-order.css'

interface PhotoOrderProps {
  photos: Photo[]
  onSave: (ids: string[] | null) => Promise<void>
  onCancel: () => void
  hasManualOrder: boolean
}

interface Drag {
  id: string
  pointerId: number
  startX: number
  startY: number
  x: number
  y: number
  active: boolean
  target: string | null
  direction: 'before' | 'after'
  frame: number
  lastTime: number
}

function Arrow({ back = false }: { back?: boolean }) {
  return <svg viewBox="0 0 20 20" fill="none" aria-hidden="true">
    <g transform={back ? 'rotate(180 10 10)' : undefined}>
      <path d="M3.5 10h12m-5-5 5 5-5 5" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
    </g>
  </svg>
}

function Grip() {
  return <svg viewBox="0 0 16 22" fill="currentColor" aria-hidden="true">
    <circle cx="5" cy="5" r="1.45" /><circle cx="11" cy="5" r="1.45" />
    <circle cx="5" cy="11" r="1.45" /><circle cx="11" cy="11" r="1.45" />
    <circle cx="5" cy="17" r="1.45" /><circle cx="11" cy="17" r="1.45" />
  </svg>
}

export default function PhotoOrder({ photos, onSave, onCancel, hasManualOrder }: PhotoOrderProps) {
  const [ordered, setOrdered] = useState<Photo[]>(() => [...photos])
  const initial = useRef(photos.map(photo => photo.id))
  const changedElsewhere = initial.current.length !== photos.length || photos.some((photo, index) => photo.id !== initial.current[index])
  const [busy, setBusy] = useState<'save' | 'reset' | null>(null)
  const [confirmReset, setConfirmReset] = useState(false)
  const [error, setError] = useState('')
  const [announcement, setAnnouncement] = useState('')
  const [dragView, setDragView] = useState<{ id: string; target: string | null; direction: 'before' | 'after' } | null>(null)
  const drag = useRef<Drag | null>(null)
  const submitting = useRef(false)
  const grid = useRef<HTMLOListElement>(null)
  const toolbar = useRef<HTMLDivElement>(null)
  const floating = useRef<HTMLDivElement>(null)
  const instructionId = useId()
  const titleId = useId()
  const disabled = busy !== null || changedElsewhere
  const floatingPhoto = dragView && ordered.find(photo => photo.id === dragView.id)

  function stopDrag() {
    if (drag.current) cancelAnimationFrame(drag.current.frame)
    drag.current = null
    setDragView(null)
  }

  useEffect(() => {
    toolbar.current?.focus({ preventScroll: true })
    const escape = (event: globalThis.KeyboardEvent) => {
      if (event.key === 'Escape' && drag.current) { event.preventDefault(); stopDrag() }
    }
    window.addEventListener('keydown', escape)
    window.addEventListener('blur', stopDrag)
    return () => {
      window.removeEventListener('keydown', escape)
      window.removeEventListener('blur', stopDrag)
      if (drag.current) cancelAnimationFrame(drag.current.frame)
      drag.current = null
    }
  }, [])

  useEffect(() => { if (changedElsewhere) stopDrag() }, [changedElsewhere])

  function move(id: string, target: number) {
    const from = ordered.findIndex(photo => photo.id === id)
    if (disabled || from < 0 || target < 0 || target >= ordered.length || target === from) return
    const next = ordered.slice()
    const [photo] = next.splice(from, 1)
    next.splice(target, 0, photo)
    setConfirmReset(false)
    setOrdered(next)
    setError('')
    setAnnouncement(`${photo.name}, posição ${target + 1} de ${next.length}.`)
  }

  function visibleEdges() {
    const height = document.documentElement.clientHeight
    const tabs = document.querySelector<HTMLElement>('.album-tabs')?.getBoundingClientRect()
    // On small screens the folder tabs occupy the bottom edge.
    const bottom = tabs && tabs.top > height / 2 && tabs.bottom >= height - 1 ? tabs.top : height
    const top = Math.max(0, Math.min(bottom, toolbar.current?.getBoundingClientRect().bottom ?? 0))
    return { top, bottom }
  }

  function photoAt(x: number, y: number, edges: ReturnType<typeof visibleEdges>) {
    const list = grid.current
    const first = list?.firstElementChild as HTMLElement | null
    if (!list || !first) return null
    const bounds = list.getBoundingClientRect()
    const top = Math.max(bounds.top, edges.top)
    const bottom = Math.min(bounds.bottom, edges.bottom)
    if (x < bounds.left - 12 || x > bounds.right + 12 || bottom <= top) return null
    const hitX = Math.min(bounds.right - 1, Math.max(bounds.left, x))
    const hitY = Math.min(bottom - 1, Math.max(top, y))
    const hit = document.elementFromPoint(hitX, hitY)?.closest<HTMLElement>('[data-testid="order-item"]')
    if (hit && list.contains(hit)) return hit
    // The midpoint of a gutter belongs to the nearest thumbnail, including an incomplete last row.
    const tile = first.getBoundingClientRect()
    const style = getComputedStyle(list)
    const columnGap = parseFloat(style.columnGap)
    const rowGap = parseFloat(style.rowGap)
    const columns = Math.max(1, Math.round((bounds.width + columnGap) / (tile.width + columnGap)))
    const col = Math.min(columns - 1, Math.floor((hitX - bounds.left + columnGap / 2) / (tile.width + columnGap)))
    const row = Math.max(0, Math.floor((hitY - bounds.top + rowGap / 2) / (tile.height + rowGap)))
    return list.children[Math.min(list.children.length - 1, row * columns + col)] as HTMLElement
  }

  function dragFrame(time: number) {
    const current = drag.current
    if (!current?.active) return
    const edges = visibleEdges()
    const zone = Math.max(20, Math.min(82, (edges.bottom - edges.top) * .19))
    const intensity = Math.min(1, Math.max(0, (current.y - edges.bottom + zone) / zone))
      - Math.min(1, Math.max(0, (edges.top + zone - current.y) / zone))
    const elapsed = Math.min(32, Math.max(1, time - current.lastTime))
    current.lastTime = time
    if (intensity) {
      window.scrollBy({ top: Math.sign(intensity) * intensity * intensity * elapsed * .95, behavior: 'instant' })
    }
    const hit = photoAt(current.x, current.y, edges)
    const id = hit?.dataset.photoId ?? null
    const direction = Number(hit?.dataset.index ?? 0) > ordered.findIndex(photo => photo.id === current.id) ? 'after' : 'before'
    if (current.target !== id || current.direction !== direction) {
      current.target = id
      current.direction = direction
      setDragView({ id: current.id, target: id, direction })
    }
    if (floating.current) {
      const width = floating.current.offsetWidth
      const left = Math.min(window.innerWidth - width - 4, Math.max(4, current.x - width / 2))
      const top = Math.max(4, current.y - floating.current.offsetHeight - 12)
      floating.current.style.transform = `translate3d(${left}px, ${top}px, 0)`
    }
    current.frame = requestAnimationFrame(dragFrame)
  }

  function startPointer(event: PointerEvent<HTMLButtonElement>, id: string) {
    if (disabled || drag.current || !event.isPrimary || event.button !== 0) return
    event.currentTarget.setPointerCapture(event.pointerId)
    drag.current = { id, pointerId: event.pointerId, startX: event.clientX, startY: event.clientY, x: event.clientX, y: event.clientY,
      active: false, target: null, direction: 'before', frame: 0, lastTime: performance.now() }
  }

  function updatePointer(event: PointerEvent<HTMLButtonElement>) {
    const current = drag.current
    if (!current || event.pointerId !== current.pointerId) return
    current.x = event.clientX
    current.y = event.clientY
    if (current.active || Math.hypot(current.x - current.startX, current.y - current.startY) < 4) return
    current.active = true
    current.lastTime = performance.now()
    setDragView({ id: current.id, target: current.id, direction: 'before' })
    current.frame = requestAnimationFrame(dragFrame)
  }

  function releasePointer(event: PointerEvent<HTMLButtonElement>) {
    const current = drag.current
    if (!current || event.pointerId !== current.pointerId) return
    if (current.active) {
      const hit = photoAt(event.clientX, event.clientY, visibleEdges())
      if (hit) move(current.id, Number(hit.dataset.index))
    }
    stopDrag()
  }

  function keyboardMove(event: KeyboardEvent<HTMLButtonElement>, id: string, index: number) {
    const backward = event.key === 'ArrowLeft' || event.key === 'ArrowUp'
    const forward = event.key === 'ArrowRight' || event.key === 'ArrowDown'
    if (!backward && !forward) return
    event.preventDefault()
    move(id, index + (forward ? 1 : -1))
  }

  async function submit(reset: boolean) {
    if (disabled || submitting.current) return
    if (reset && !confirmReset) {
      setConfirmReset(true)
      return
    }
    stopDrag()
    submitting.current = true
    setBusy(reset ? 'reset' : 'save')
    setError('')
    try {
      await onSave(reset ? null : ordered.map(photo => photo.id))
    } catch (cause) {
      window.scrollTo({ top: 0, behavior: 'instant' })
      setError(cause instanceof Error && cause.message ? cause.message : 'Não foi possível salvar a ordem. Tente novamente.')
    } finally {
      submitting.current = false
      setBusy(null)
    }
  }

  return <section className="photo-order" data-testid="photo-order" aria-labelledby={titleId} aria-busy={busy !== null}>
    <div className="photo-order-toolbar" tabIndex={-1} ref={toolbar}>
      <h2 id={titleId}>Reordenar fotos</h2>
      <div className="photo-order-actions">
        <button type="button" className="photo-order-cancel" data-testid="order-cancel" onClick={onCancel} disabled={busy !== null}>Cancelar</button>
        <button type="button" className="photo-order-save" data-testid="order-save" onClick={() => void submit(false)}
          disabled={disabled || ordered.length === 0}>{busy === 'save' ? 'Salvando…' : 'Salvar ordem'}</button>
      </div>
    </div>
    <div className="photo-order-notes">
      <p id={instructionId}>{ordered.length ? 'Arraste pela alça ou use as setas para mover as fotos.' : 'Esta pasta ainda está vazia.'}</p>
      {hasManualOrder && <button type="button" data-testid="order-reset" disabled={disabled}
        onBlur={() => setConfirmReset(false)} onClick={() => void submit(true)}>
        {busy === 'reset' ? 'Restaurando…' : confirmReset ? 'Confirmar restauração' : 'Restaurar ordem automática'}
      </button>}
    </div>
    {(changedElsewhere || error) && <p className="photo-order-error" role="alert">
      {changedElsewhere ? 'A lista de fotos mudou. Cancele e abra a organização novamente para usar a lista atual.' : error}
    </p>}
    <p className="photo-order-announcement" role="status">{announcement}</p>
    <ol ref={grid} className="photo-order-grid" data-testid="order-grid" aria-label="Ordem das fotos">
      {ordered.map((photo, index) => {
        const isOrigin = dragView?.id === photo.id
        const isTarget = !isOrigin && dragView?.target === photo.id
        return <li key={photo.id} data-testid="order-item" data-photo-id={photo.id} data-index={index}
          data-dragging={isOrigin || undefined} data-drop-target={isTarget || undefined} data-drop-side={isTarget ? dragView.direction : undefined}>
          <div className="photo-order-image">
            <img src={photo.thumbnail || photo.src} alt="" loading="lazy" decoding="async" draggable={false} />
            <span className="photo-order-position" aria-hidden="true">{index + 1}</span>
            <button type="button" className="photo-order-grip" data-testid="order-grip" disabled={disabled || ordered.length < 2}
              aria-label={`Arrastar ${photo.name}`} aria-describedby={instructionId} title="Arrastar para reordenar"
              onPointerDown={event => startPointer(event, photo.id)} onPointerMove={updatePointer} onPointerUp={releasePointer}
              onPointerCancel={stopDrag} onLostPointerCapture={stopDrag} onKeyDown={event => keyboardMove(event, photo.id, index)}>
              <Grip />
            </button>
          </div>
          <div className="photo-order-label" title={photo.name}>{photo.name}</div>
          <div className="photo-order-steps">
            <button type="button" data-testid="order-previous" disabled={disabled || index === 0}
              aria-label={`Mover ${photo.name} para antes`} title="Mover para antes" onClick={() => move(photo.id, index - 1)}><Arrow back /></button>
            <button type="button" data-testid="order-next" disabled={disabled || index === ordered.length - 1}
              aria-label={`Mover ${photo.name} para depois`} title="Mover para depois" onClick={() => move(photo.id, index + 1)}><Arrow /></button>
          </div>
        </li>
      })}
    </ol>
    {floatingPhoto && <div ref={floating} className="photo-order-floating" aria-hidden="true">
      <img src={floatingPhoto.thumbnail || floatingPhoto.src} alt="" />
    </div>}
  </section>
}
