import { useEffect, useId, useRef, useState } from 'react'
import type { Folder } from './model'
import './gallery.css'

interface AlbumHeaderProps {
  folders: Folder[]
  folderId: string | null
  onFolder: (id: string) => void
  onHome: () => void
  signedIn: boolean
  owner: boolean
  accountBusy: boolean
  onAccountAction: () => void
}

export default function AlbumHeader({ folders, folderId, onFolder, onHome, signedIn, owner, accountBusy, onAccountAction }: AlbumHeaderProps) {
  const [open, setOpen] = useState(false)
  const menuId = useId()
  const menu = useRef<HTMLDivElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const firstAction = useRef<HTMLButtonElement>(null)
  const tabList = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const list = tabList.current
    const current = list?.querySelector<HTMLElement>('[aria-current="page"]')
    if (!list || !current) return
    const bounds = list.getBoundingClientRect()
    const item = current.getBoundingClientRect()
    if (item.left < bounds.left || item.right > bounds.right) {
      list.scrollLeft += item.left - bounds.left - (bounds.width - item.width) / 2
    }
  }, [folderId, folders])

  useEffect(() => {
    if (!open) return
    firstAction.current?.focus()
    const closeOnOutside = (event: PointerEvent) => {
      if (event.target instanceof Node && !menu.current?.contains(event.target)) setOpen(false)
    }
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        setOpen(false)
        trigger.current?.focus()
      }
    }
    document.addEventListener('pointerdown', closeOnOutside)
    document.addEventListener('keydown', closeOnEscape)
    return () => {
      document.removeEventListener('pointerdown', closeOnOutside)
      document.removeEventListener('keydown', closeOnEscape)
    }
  }, [open])

  return (
    <header className={`album-header ${folderId === null ? 'album-header--home' : ''}`}>
      <button className="album-brand" type="button" onClick={() => { setOpen(false); onHome() }} aria-label="Leonida Memories — início">
        <svg className="album-mark" viewBox="0 0 52 28" fill="currentColor" aria-hidden="true">
          <path d="M3 2h7v18h10v6H3zM22 26V2h6.5L36 14.4 43.5 2H50v24h-7V14.2l-7 10.6-7-10.6V26z" />
        </svg>
        <span className="album-wordmark">Leonida Memories</span>
      </button>
      {folderId !== null && folders.length > 0 && (
        <nav aria-label="Pastas do álbum" className="album-tabs">
          <div className="album-tabs-scroll" ref={tabList}>
            {folders.map(folder => (
              <button key={folder.id} type="button" aria-current={folder.id === folderId ? 'page' : undefined}
                onClick={() => { setOpen(false); onFolder(folder.id) }}>
                {folder.name}
              </button>
            ))}
          </div>
        </nav>
      )}
      <div className="album-account" ref={menu} onBlur={event => {
        if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) setOpen(false)
      }}>
        <button ref={trigger} className="album-menu-trigger" type="button" aria-label={open ? 'Fechar menu' : 'Abrir menu'}
          aria-expanded={open} aria-controls={menuId} onClick={() => setOpen(!open)}>
          <span /><span />
        </button>
        {open && (
          <div id={menuId} className="album-account-panel">
            {signedIn && !owner && <p className="album-account-role">Sua conta tem acesso de leitura.</p>}
            <button ref={firstAction} type="button" disabled={accountBusy} onClick={() => {
              setOpen(false)
              onAccountAction()
              trigger.current?.focus()
            }}>{signedIn ? 'Sair da conta' : 'Entrar com GitHub'}</button>
          </div>
        )}
      </div>
    </header>
  )
}
