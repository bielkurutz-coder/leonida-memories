import { lazy, Suspense, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import AlbumHeader from './AlbumHeader'
import Gallery from './Gallery'
import Home from './Home'
import Viewer from './Viewer'
import { ManagementMenu, SelectionActions } from './Management'
import { sortPhotos, type Album, type Command, type Sort } from './model'
import { configured, getAccess, getAlbum, onAuthChange, retryCleanup, saveCommand, signIn, signOut } from './cloud'

const PhotoOrder = lazy(() => import('./PhotoOrder'))

interface Route { folderId: string | null; photoId: string | null }

function readRoute(): Route {
  const parts = location.hash.slice(1).split('/').filter(Boolean)
  return {
    folderId: parts[0] === 'folder' ? parts[1] || null : null,
    photoId: parts[2] === 'photo' ? parts[3] || null : null,
  }
}

export default function App() {
  const [album, setAlbum] = useState<Album | null>(null)
  const [catalogError, setCatalogError] = useState(false)
  const [access, setAccess] = useState<'visitor' | 'reader' | 'owner'>('visitor')
  const [authError, setAuthError] = useState('')
  const [cleanupPending, setCleanupPending] = useState(false)
  const [accountBusy, setAccountBusy] = useState(false)
  const [cleaning, setCleaning] = useState(false)
  const loadSequence = useRef(0)
  const authSequence = useRef(0)
  const owner = access === 'owner'
  const [route, setRoute] = useState(readRoute)
  const [sortOverride, setSort] = useState<Sort | null>(null)
  const [ordering, setOrdering] = useState(false)
  const [selecting, setSelecting] = useState(false)
  const [selected, setSelected] = useState<Set<string>>(() => new Set())
  const origin = useRef<HTMLElement | null>(null)
  const folder = album?.folders.find(item => item.id === route.folderId)
  const contents = album && folder ? album.photos.filter(photo => photo.folderId === folder.id) : []
  const hasManualOrder = contents.some(photo => photo.manualPosition !== null)
  const sort = sortOverride && (sortOverride !== 'manual' || hasManualOrder)
    ? sortOverride : hasManualOrder ? 'manual' : 'capture'
  const photos = sortPhotos(contents, sort)
  const active = photos.find(photo => photo.id === route.photoId)

  const reload = useCallback(async () => {
    const version = ++loadSequence.current
    try {
      const latest = await getAlbum()
      if (loadSequence.current === version) { setAlbum(latest); setCatalogError(false) }
    } catch {
      if (loadSequence.current === version) setCatalogError(true)
    }
  }, [])

  const refreshAccess = useCallback(async () => {
    const version = ++authSequence.current
    try {
      const role = await getAccess()
      if (authSequence.current === version) { setAccess(role); setAuthError('') }
    } catch {
      if (authSequence.current === version) {
        setAccess('visitor')
        setAuthError('Não foi possível verificar sua sessão.')
      }
    }
  }, [])

  const cleanStorage = useCallback(async () => {
    setCleaning(true)
    try { await retryCleanup(); setCleanupPending(false) }
    catch { setCleanupPending(true) }
    finally { setCleaning(false) }
  }, [])

  useEffect(() => {
    if (!configured) return
    void reload()
    void refreshAccess()
    const unsubscribe = onAuthChange(() => void refreshAccess())
    return () => {
      loadSequence.current++
      authSequence.current++
      unsubscribe()
    }
  }, [refreshAccess, reload])

  useEffect(() => {
    if (owner) void cleanStorage()
    else { stopSelecting(); setOrdering(false); setCleanupPending(false) }
  }, [owner, cleanStorage])

  async function accountAction() {
    if (accountBusy) return
    setAccountBusy(true)
    setAuthError('')
    try {
      if (access === 'visitor') {
        await signIn()
      } else {
        await signOut()
        authSequence.current++
        setAccess('visitor')
      }
    } catch {
      setAuthError(access === 'visitor' ? 'Não foi possível iniciar a entrada com GitHub.' : 'Não foi possível sair da conta.')
    } finally { setAccountBusy(false) }
  }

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
    setOrdering(false)
    setSort(null)
    const homeReturn = route.folderId === null && history.state?.homeReturn
    window.scrollTo({ top: homeReturn ? homeReturn.y : 0, behavior: 'instant' })
    if (homeReturn) {
      document.querySelector<HTMLButtonElement>(`button.album-folder-card[data-folder-id="${CSS.escape(homeReturn.folderId)}"]`)?.focus({ preventScroll: true })
    }
  }, [route.folderId, Boolean(album)])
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
  function finishOrder() {
    setOrdering(false)
    window.scrollTo({ top: 0, behavior: 'instant' })
    requestAnimationFrame(() => document.getElementById('album-folder-title')?.focus({ preventScroll: true }))
  }
  async function saveOrder(ids: string[] | null) {
    if (!folder) return
    const expectedIds = sortPhotos(contents, 'manual')
      .filter(photo => photo.manualPosition !== null).map(photo => photo.id)
    await change({ type: 'order', folderId: folder.id, ids, expectedIds })
    setSort(null)
    finishOrder()
  }
  async function change(command: Command) {
    if (!owner) throw new Error('Entre com a conta proprietária para editar.')
    await saveCommand(command)
    // The write is committed even if a later catalog refresh needs a retry.
    if (command.type === 'move' || command.type === 'removePhotos') {
      if (active && command.ids.includes(active.id)) navigate(folder?.id || null, null, true)
      stopSelecting()
    }
    if (command.type === 'removeFolder' && command.id === folder?.id) navigate(null, null, true)
    if (command.type === 'removePhotos') void cleanStorage()
    await reload()
  }

  if (!configured || !album) {
    const message = !configured ? 'O serviço de fotos ainda não está conectado.'
      : catalogError ? 'Não foi possível carregar as fotos.' : 'Carregando o álbum…'
    return <main className="album-load">
      <h1>Leonida Memories</h1><p role={catalogError ? 'alert' : 'status'}>{message}</p>
      {configured && catalogError && <button type="button" onClick={() => void reload()}>Tentar novamente</button>}
    </main>
  }

  return <>
    {catalogError && <div className="album-feedback" role="alert">
      A exibição do álbum precisa ser atualizada. <button type="button" onClick={() => void reload()}>Atualizar</button>
    </div>}
    {authError && <div className="album-feedback" role="alert">{authError}{' '}
      <button type="button" onClick={() => void refreshAccess()}>Verificar sessão</button>
    </div>}
    {cleanupPending && owner && <div className="album-feedback" role="status">
      Há arquivos pendentes de limpeza no armazenamento.{' '}
      <button type="button" disabled={cleaning} onClick={() => void cleanStorage()}>Tentar limpeza novamente</button>
    </div>}
    <div inert={Boolean(active)}>
      <AlbumHeader folders={album.folders} folderId={folder?.id || null} onFolder={id => navigate(id)}
        onHome={() => { navigate(null); window.scrollTo({ top: 0, behavior: 'instant' }) }}
        signedIn={access !== 'visitor'} owner={owner} accountBusy={accountBusy} onAccountAction={() => void accountAction()} />
      {folder ? <Gallery folder={folder} photos={photos} sort={sort} onSort={setSort} hasManualOrder={hasManualOrder}
        orderEditor={owner && ordering && <Suspense fallback={<p role="status">Carregando fotos…</p>}>
          <PhotoOrder key={folder.id} photos={photos} hasManualOrder={hasManualOrder}
            onSave={saveOrder} onCancel={() => { finishOrder(); void reload() }} />
        </Suspense>}
        onOpen={(id, element) => { origin.current = element; navigate(folder.id, id) }}
        manager={owner && <ManagementMenu key={folder.id} kind="folder" folderId={folder.id} album={album}
          onCommand={change} onUploadsDone={reload} onReorder={() => { stopSelecting(); setOrdering(true) }}
          onSelectMode={() => setSelecting(true)} />}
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
