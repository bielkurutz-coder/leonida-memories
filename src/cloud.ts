import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { preparePhoto, type PreparedPhoto } from './cloudImages'
import type { Album, Command } from './model'

const url: string = import.meta.env.VITE_SUPABASE_URL?.trim() ?? ''
const publicKey: string = (import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || import.meta.env.VITE_SUPABASE_ANON_KEY || '').trim()
export const configured = Boolean(url && publicKey)
const bucket = 'album-media'
let client: SupabaseClient | undefined

function service() {
  if (!configured) throw new Error('A conexão do álbum com o Supabase ainda não foi configurada.')
  client ??= createClient(url, publicKey, { auth: { flowType: 'pkce' } })
  return client
}

const messages: Record<string, string> = {
  'Only the album owner can edit': 'Entre com a conta do GitHub que administra o álbum.',
  'Folder no longer exists': 'A pasta foi excluída. Atualize o álbum para escolher outra.',
  'Destination folder no longer exists': 'A pasta de destino mudou. Atualize o álbum e escolha outra.',
  'Featured photo no longer belongs to this folder': 'A foto já saiu desta pasta. Atualize o álbum antes de escolher o destaque.',
  'Photo order changed': 'A pasta mudou em outro aparelho. Cancele para atualizar as fotos e tente de novo.',
  'Photo no longer exists': 'A foto já foi excluída. Atualize o álbum.',
  'Some photos no longer exist': 'Uma das fotos selecionadas já foi excluída. Atualize a seleção.',
  'Choose a destination for the photos': 'Escolha uma pasta de destino para as fotos.',
  'This photo has been deleted': 'Esta foto foi excluída durante o envio.',
  'Photo cleanup is pending': 'A limpeza da tentativa anterior ainda está pendente.',
  'Reservation belongs to a different upload': 'Esta tentativa pertence a outro arquivo. Selecione a foto de novo.',
  'Upload folder changed': 'O destino deste envio mudou. Selecione a pasta novamente.',
  'Album storage quota exceeded': 'O álbum atingiu a cota de 1 GB. Libere espaço antes de tentar novamente.',
  'Upload is no longer active': 'O envio expirou ou a pasta foi excluída. Confira o destino e tente novamente.',
  'Upload is incomplete or does not match its reservation': 'O envio chegou incompleto. Tente novamente para concluir.',
}

function explain(error: { message: string; code?: string }, fallback: string): Error {
  return new Error(messages[error.message] || (error.code === '42501' ? messages['Only the album owner can edit'] : fallback), { cause: error })
}

async function rpc<T>(name: string, args: Record<string, unknown> = {}): Promise<T> {
  const { data, error } = await service().rpc(name, args)
  if (error) throw explain(error, 'Não foi possível sincronizar o álbum. Confira sua conexão e tente novamente.')
  return data as T
}

interface Catalog {
  folders: { id: string; name: string; slot: number | null; featured_id: string | null }[]
  photos: { id: string; folder_id: string; name: string; caption: string; added_at: string; captured_at: string | null; manual_position?: number | null }[]
}

export async function getAlbum(): Promise<Album> {
  const catalog = await rpc<Catalog>('album_catalog')
  const storage = service().storage.from(bucket)
  const asset = (id: string, file: string) => storage.getPublicUrl(id + '/' + file).data.publicUrl
  return {
    folders: catalog.folders.map(folder => ({ id: folder.id, name: folder.name, slot: folder.slot, featuredId: folder.featured_id })),
    photos: catalog.photos.map(photo => ({
      id: photo.id, folderId: photo.folder_id, name: photo.name, caption: photo.caption,
      manualPosition: photo.manual_position ?? null,
      addedAt: new Date(photo.added_at).toISOString(),
      capturedAt: photo.captured_at ? new Date(photo.captured_at).toISOString() : null,
      src: asset(photo.id, 'preview.webp'), thumbnail: asset(photo.id, 'thumbnail.webp'), original: asset(photo.id, 'original'),
    })),
  }
}

export async function getAccess(): Promise<'visitor' | 'reader' | 'owner'> {
  const auth = service().auth
  const initialization = await auth.initialize()
  if (initialization.error) throw explain(initialization.error, 'Não foi possível concluir a entrada pelo GitHub.')
  const { data, error } = await auth.getSession()
  if (error) throw explain(error, 'Não foi possível conferir sua sessão.')
  if (!data.session) return 'visitor'
  return await rpc<boolean>('album_is_owner') ? 'owner' : 'reader'
}

export function onAuthChange(callback: () => void): () => void {
  if (!configured) return () => {}
  // Supabase holds its session lock while notifying subscribers. Read the session only after it releases the lock.
  let active = true
  const { data } = service().auth.onAuthStateChange(event => {
    if (event !== 'INITIAL_SESSION') window.setTimeout(() => { if (active) callback() }, 0)
  })
  return () => { active = false; data.subscription.unsubscribe() }
}

export async function signIn(): Promise<void> {
  const redirect = new URL(window.location.href)
  redirect.hash = ''
  redirect.search = ''
  redirect.pathname = redirect.pathname.replace(/\/index\.html$/, '/').replace(/\/?$/, '/')
  const { error } = await service().auth.signInWithOAuth({ provider: 'github', options: { redirectTo: redirect.href } })
  if (error) throw explain(error, 'Não foi possível iniciar a entrada pelo GitHub.')
}

export async function signOut(): Promise<void> {
  const { error } = await service().auth.signOut({ scope: 'local' })
  if (error) throw explain(error, 'Não foi possível sair da sua conta.')
}

export async function saveCommand(command: Exclude<Command, { type: 'upload' }>): Promise<void> {
  switch (command.type) {
    case 'create': return rpc('album_create_folder', { p_name: command.name, p_id: command.id })
    case 'rename': return rpc('album_rename_folder', { p_id: command.id, p_name: command.name })
    case 'feature': return rpc('album_set_feature', { p_folder_id: command.folderId, p_photo_id: command.id })
    case 'order': return rpc('album_set_order', {
      p_folder_id: command.folderId, p_photo_ids: command.ids, p_expected_ids: command.expectedIds,
    })
    case 'caption': return rpc('album_set_caption', { p_photo_id: command.id, p_caption: command.caption })
    case 'move': return rpc('album_move_photos', { p_photo_ids: command.ids, p_to: command.to })
    case 'removePhotos': return rpc('album_delete_photos', { p_photo_ids: command.ids })
    case 'removeFolder': return rpc('album_delete_folder', { p_id: command.id, p_to: command.to ?? null, p_new_name: command.newFolderName ?? null })
  }
}

// Keep the same encoded bytes during a retry. The UI retains the File while its result is actionable.
const staged = new WeakMap<File, PreparedPhoto>()

export async function uploadPhoto(folderId: string, file: File, photoId: string): Promise<void> {
  const prepared = staged.get(file) ?? await preparePhoto(file)
  staged.set(file, prepared)
  const reservation = await rpc<string>('album_reserve_photo', {
    p_photo_id: photoId, p_folder_id: folderId, p_name: file.name, p_mime: prepared.mime,
    p_original_bytes: prepared.original.size, p_thumbnail_bytes: prepared.thumbnail.size,
    p_preview_bytes: prepared.preview.size, p_captured_at: prepared.capturedAt,
  })
  if (reservation !== 'published') {
    const storage = service().storage.from(bucket)
    const parts: [string, Blob][] = [['original', prepared.original], ['thumbnail.webp', prepared.thumbnail], ['preview.webp', prepared.preview]]
    for (const [name, part] of parts) {
      const { error } = await storage.upload(photoId + '/' + name, part, { contentType: part.type, upsert: false, cacheControl: '3600' })
      if (!error) continue
      // Storage versions report pre-existing objects as either 409 or a 400 Duplicate.
      const conflict = String(error.statusCode) === '409' || /already exists|duplicate/i.test(error.message)
      if (!conflict) throw explain(error, 'O envio foi interrompido. Tente novamente para concluir a foto.')
    }
    await rpc('album_publish_photo', { p_photo_id: photoId })
  }
  staged.delete(file)
}

export async function retryCleanup(): Promise<void> {
  const pending = await rpc<string[]>('album_pending_cleanup')
  const storage = service().storage.from(bucket)
  const failures: unknown[] = []
  for (const id of pending) {
    try {
      const paths = ['original', 'thumbnail.webp', 'preview.webp'].map(name => id + '/' + name)
      const { error } = await storage.remove(paths)
      if (error) throw error
      await rpc('album_finish_cleanup', { p_photo_id: id })
    } catch (error) {
      failures.push(error)
    }
  }
  if (failures.length) throw new Error('Alguns arquivos ainda aguardam limpeza. Tente novamente para liberar o espaço.', { cause: failures[0] })
}
