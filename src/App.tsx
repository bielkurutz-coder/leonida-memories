import { useEffect, useLayoutEffect, useReducer, useRef, useState } from 'react'
import AlbumHeader from './AlbumHeader'
import Gallery from './Gallery'
import Home from './Home'
import Viewer from './Viewer'
import { ManagementMenu, SelectionActions } from './Management'
import { createPreviewAlbum, sortPhotos, updateAlbum, type Command, type Sort } from './model'

interface Route { folderId: string | null; photoId: string | null }

function readRoute(): Route {
  const parts = location.hash.slice(1).split('/').filter(Boolean)
  return {
    folderId: parts[0] === 'folder' ? parts[1] || null : null,
    photoId: parts[2] === 'photo' ? parts[3] || null : null,
  }
}

export default function App() {
  const [album, dispatch] = useReducer(updateAlbum, null, createPreviewAlbum)
  const [route, setRoute] = useState(readRoute)
  const [owner, setOwner] = useState(() => new URLSearchParams(location.search).get('mode') === 'owner')
  const [sort, setSort] = useState<Sort>('capture')
  const [selecting, setSelecting] = useState(false)
  const [selected, setSelected] = useState<Set<string>>(() => new Set())
  const origin = useRef<HTMLElement | null>(null)
  const folder = album.folders.find(item => item.id === route.folderId)
  const photos = folder ? sortPhotos(album.photos.filter(photo => photo.folderId === folder.id), sort) : []
  const active = photos.find(photo => photo.id === route.photoId)

  useEffect(() => {
    const sync = () => setRoute(readRoute())
    const previousRestoration = history.scrollRestoration
    history.scrollRestoration = 'manual'
    window.addEventListener('hashchange', sync)
    window.addEventListener('popstate', sync)
    return () => {
      history.scrollRestoration = previousRestoration
      window.removeEventListener('hashchange', sync)
      window.removeEventListener('popstate', sync)
    }
  }, [])
  useEffect(() => {
    document.title = [active?.name, folder?.name, 'Leonida Memories'].filter(Boolean).join(' · ')
  }, [active?.name, folder?.name])
  useLayoutEffect(() => {
    stopSelecting()
    const homeReturn = route.folderId === null && history.state?.homeReturn
    window.scrollTo({ top: homeReturn ? homeReturn.y : 0, behavior: 'instant' })
    if (homeReturn) {
      document.querySelector<HTMLButtonElement>(`button.album-folder-card[data-folder-id="${CSS.escape(homeReturn.folderId)}"]`)?.focus({ preventScroll: true })
    }
  }, [route.folderId])
  const lastViewing = useRef(false)
  useLayoutEffect(() => {
    if (lastViewing.current && !active && origin.current?.isConnected) origin.current.focus({preventScroll:true})
    lastViewing.current = Boolean(active)
  }, [active?.id])

  function navigate(folderId: string | null, photoId: string | null = null, replace = false) {
    const path = folderId ? '#/folder/' + folderId + (photoId ? '/photo/' + photoId : '') : '#/'
    if (location.hash !== path) {
      if (!route.folderId && folderId && !replace) {
        history.replaceState({ ...history.state, homeReturn: { y: window.scrollY, folderId } }, '')
      }
      if (replace) history.replaceState(history.state, '', path)
      else history.pushState({ openedPhoto: Boolean(photoId) }, '', path)
    }
    setRoute({ folderId, photoId })
  }
  function closeViewer() {
    if (history.state?.openedPhoto) history.back()
    else navigate(folder?.id || null, null, true)
  }
  function stopSelecting() { setSelecting(false); setSelected(new Set()) }
  function choose(id: string) {
    setSelected(previous => {
      const next = new Set(previous)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }
  function change(command: Command) {
    if (!owner) return
    dispatch(command)
    if (command.type === 'move' || command.type === 'removePhotos') {
      if (active && command.ids.includes(active.id)) navigate(folder?.id || null, null, true)
      stopSelecting()
    }
    if (command.type === 'removeFolder' && command.id === folder?.id) navigate(null, null, true)
  }

  return <>
    <div inert={Boolean(active)}>
      <AlbumHeader folders={album.folders} folderId={folder?.id || null} onFolder={id => navigate(id)}
        onHome={() => { navigate(null); window.scrollTo({ top: 0, behavior: 'instant' }) }}
        owner={owner} onToggleOwner={() => { setOwner(!owner); stopSelecting() }} />
      {folder ? <Gallery folder={folder} photos={photos} sort={sort} onSort={setSort}
        onOpen={(id, element) => { origin.current = element; navigate(folder.id, id) }}
        manager={owner && <ManagementMenu key={folder.id} kind="folder" folderId={folder.id} album={album}
          onCommand={change} onSelectMode={() => setSelecting(true)} />}
        selecting={selecting} selected={selected} onSelect={choose}
        selectionBar={owner && selecting && <SelectionActions album={album} folderId={folder.id} selected={selected}
          onCommand={change} onCancel={stopSelecting} />}
      /> : <Home folders={album.folders} photos={album.photos} onFolder={id => navigate(id)}
        manager={owner && <ManagementMenu kind="home" album={album} onCommand={change} />} />}
    </div>
    {folder && active && <Viewer photos={photos} photoId={active.id} folderName={folder.name} origin={origin.current}
      onChange={id => navigate(folder.id, id, true)} onClose={closeViewer}
      ownerActions={owner && <ManagementMenu key={active.id} kind="photo" album={album} photoId={active.id} folderId={folder.id} onCommand={change} />} />}
  </>
}
