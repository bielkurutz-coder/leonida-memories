import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import type { FormEvent, KeyboardEvent, ReactNode } from 'react';
import { createPortal } from 'react-dom';
import type { Album, Command } from './model';
import { uploadPhoto } from './cloud';
import './management.css';

type Action = 'order' | 'pin' | 'unpin' | 'create' | 'rename' | 'upload' | 'select' | 'move' | 'removePhotos' | 'feature' | 'caption' | 'removeFolder';
type MenuKind = 'home' | 'folder' | 'photo';
type SendCommand = (command: Command) => Promise<void>;

const titles: Record<Action, string> = {
  order: 'Reordenar fotos', pin: 'Usar no mosaico', unpin: 'Voltar ao automático',
  create: 'Criar pasta', rename: 'Renomear pasta', upload: 'Adicionar fotos', select: 'Selecionar',
  move: 'Mover fotos', removePhotos: 'Excluir fotos', feature: 'Escolher destaque',
  caption: 'Editar legenda', removeFolder: 'Excluir pasta',
};
const actions: Record<MenuKind, Action[]> = {
  home: ['create'], folder: ['upload', 'select', 'order', 'feature', 'rename', 'removeFolder'],
  photo: ['pin', 'unpin', 'caption', 'move', 'removePhotos'],
};
const menuNames: Record<MenuKind, string> = { home: 'Organizar', folder: 'Organizar pasta', photo: 'Organizar foto' };

function countPhotos(count: number) {
  return count === 1 ? '1 foto' : `${count} fotos`;
}

function actionTitle(action: Action, count: number) {
  if (count === 1 && action === 'move') return 'Mover foto';
  if (count === 1 && action === 'removePhotos') return 'Excluir foto';
  return titles[action];
}

type ContextProps = {
  album: Album;
  folderId?: string;
  onCommand: SendCommand;
  onUploadsDone?: () => Promise<void>;
};

type MenuProps = ContextProps & {
  kind: MenuKind;
  photoId?: string;
  onSelectMode?: () => void;
  onReorder?: () => void;
};

export function ManagementMenu({ kind, album, folderId, photoId, onCommand, onUploadsDone, onSelectMode, onReorder }: MenuProps) {
  const [isOpen, setOpen] = useState(false);
  const [action, setAction] = useState<Action | null>(null);
  const [anchor, setAnchor] = useState({ left: 0, top: 0 });
  const trigger = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const menuId = useId();
  const folder = album.folders.find(item => item.id === folderId);
  const photos = album.photos.filter(photo => photo.folderId === folderId);
  const available = actions[kind].filter(item => {
    if (item === 'select') return onSelectMode;
    if (item === 'order') return onReorder;
    if (item === 'pin') return folder?.slot != null && folder.featuredId !== photoId;
    if (item === 'unpin') return folder?.slot != null && folder.featuredId === photoId;
    return true;
  });
  const name = menuNames[kind];

  useLayoutEffect(() => {
    const list = menu.current;
    const button = trigger.current;
    if (!isOpen || !list || !button) return;
    const position = () => {
      const rect = button.getBoundingClientRect();
      const { offsetWidth, offsetHeight } = list;
      const below = rect.bottom + 5;
      const above = rect.top - offsetHeight - 5;
      setAnchor({
        left: Math.max(8, Math.min(rect.left, window.innerWidth - offsetWidth - 8)),
        top: below + offsetHeight <= window.innerHeight - 8 ? below : Math.max(8, above),
      });
    };
    position();
    list.querySelector<HTMLButtonElement>('button:enabled')?.focus({ preventScroll: true });
    const pointerDown = (event: PointerEvent) => {
      const target = event.target as Node;
      if (!button.contains(target) && !list.contains(target)) setOpen(false);
    };
    document.addEventListener('pointerdown', pointerDown, true);
    window.addEventListener('resize', position);
    window.addEventListener('scroll', position, true);
    return () => {
      document.removeEventListener('pointerdown', pointerDown, true);
      window.removeEventListener('resize', position);
      window.removeEventListener('scroll', position, true);
    };
  }, [isOpen]);

  function returnFocus() {
    trigger.current?.focus({ preventScroll: true });
  }

  function menuKey(event: KeyboardEvent<HTMLDivElement>) {
    event.stopPropagation();
    if (event.key === 'Escape' || event.key === 'Tab') {
      if (event.key === 'Escape') event.preventDefault();
      returnFocus();
      setOpen(false);
      return;
    }
    if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return;
    event.preventDefault();
    const items = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>('button:enabled'));
    const index = items.indexOf(document.activeElement as HTMLButtonElement);
    let next = (index + (event.key === 'ArrowUp' ? -1 : 1) + items.length) % items.length;
    if (event.key === 'Home') next = 0;
    if (event.key === 'End') next = items.length - 1;
    items[next]?.focus();
  }

  function choose(item: Action) {
    setOpen(false);
    returnFocus();
    if (item === 'select') onSelectMode?.();
    else if (item === 'order') onReorder?.();
    else setAction(item);
  }

  return <>
    <button type="button" className="management-trigger" ref={trigger} title={name} aria-label={name}
      aria-haspopup="menu" aria-expanded={isOpen} aria-controls={isOpen ? menuId : undefined}
      onClick={event => { event.stopPropagation(); setOpen(!isOpen); }}
      onKeyDown={event => {
        if (event.key === 'ArrowDown') { event.preventDefault(); event.stopPropagation(); setOpen(true); }
      }}>
      <svg aria-hidden="true" width="21" height="6" viewBox="0 0 21 6" fill="currentColor">
        <circle cx="3" cy="3" r="2"/><circle cx="10.5" cy="3" r="2"/><circle cx="18" cy="3" r="2"/>
      </svg>
    </button>
    {isOpen && createPortal(
      <div id={menuId} data-management-layer="" role="menu" aria-label={name} className="management-menu"
        ref={menu} style={anchor} onKeyDown={menuKey} onClick={event => event.stopPropagation()}>
        {available.map(item => <button key={item} type="button" role="menuitem" tabIndex={-1}
          disabled={(item === 'select' && !photos.length) ||
            (item === 'order' && photos.length < 2 && !photos.some(photo => photo.manualPosition != null)) ||
            (item === 'move' && album.folders.length < 2)}
          data-danger={item === 'removeFolder' || item === 'removePhotos' || undefined}
          onClick={() => choose(item)}>
          {actionTitle(item, photoId ? 1 : 0)}
          {item === 'feature' && folder?.slot != null && <small aria-hidden="true">Mosaico e capa da pasta</small>}
        </button>)}
      </div>, document.body)}
    {action && <OrganizerDialog action={action} album={album} folderId={folderId} ids={photoId ? [photoId] : []}
      onCommand={onCommand} onUploadsDone={onUploadsDone} onClose={() => { setAction(null); returnFocus(); }}/>}
  </>;
}

type SelectionProps = ContextProps & { folderId: string; selected: Set<string>; onCancel: () => void };

export function SelectionActions({ album, folderId, selected, onCommand, onCancel }: SelectionProps) {
  const [action, setAction] = useState<'move' | 'removePhotos' | null>(null);
  return <>
    <div className="management-selection" role="toolbar" aria-label="Ações da seleção">
      <span role="status">{selected.size === 1 ? '1 foto selecionada' : `${selected.size} fotos selecionadas`}</span>
      <div className="management-selection-actions">
        <button type="button" disabled={!selected.size || album.folders.length < 2} onClick={() => setAction('move')}>Mover</button>
        <button type="button" disabled={!selected.size} data-danger onClick={() => setAction('removePhotos')}>Excluir</button>
        <button type="button" onClick={onCancel}>Cancelar</button>
      </div>
    </div>
    {action && <OrganizerDialog action={action} album={album} folderId={folderId} ids={[...selected]}
      onClose={() => setAction(null)} onCommand={async command => { await onCommand(command); onCancel(); }}/>}
  </>;
}

function Modal({ title, children, busy, onClose }: { title: string; children: ReactNode; busy: boolean; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useLayoutEffect(() => {
    const el = ref.current;
    el?.showModal();
    return () => { el?.close(); };
  }, []);
  return createPortal(<dialog ref={ref} aria-labelledby={titleId} data-management-layer="" className="management-dialog"
    onClick={event => {
      event.stopPropagation();
      if (!busy && event.target === event.currentTarget) {
        const r = event.currentTarget.getBoundingClientRect();
        if (event.clientX < r.left || event.clientX > r.right || event.clientY < r.top || event.clientY > r.bottom) onClose();
      }
    }}
    onKeyDown={event => event.stopPropagation()} onCancel={event => { event.preventDefault(); event.stopPropagation(); if (!busy) onClose(); }}>
    <div className="management-dialog-heading">
      <h2 id={titleId}>{title}</h2>
      <button className="management-dismiss" disabled={busy} type="button" aria-label="Fechar diálogo" onClick={onClose}>
        <svg aria-hidden="true" width="17" height="17" viewBox="0 0 20 20" stroke="currentColor" strokeWidth="1.7">
          <path d="m4 4 12 12m0-12L4 16"/>
        </svg>
      </button>
    </div>
    {children}
  </dialog>, document.body);
}

function Footer({ label, onClose, disabled, danger, busy = false }: { label: string; onClose: () => void; disabled?: boolean; danger?: boolean; busy?: boolean }) {
  return <div className="management-footer">
    <button type="button" className="management-secondary" disabled={busy} onClick={onClose}>Cancelar</button>
    <button type="submit" className="management-primary" disabled={disabled || busy} data-danger={danger || undefined}>{label}</button>
  </div>;
}

type DialogProps = ContextProps & { action: Action; ids: string[]; onClose: () => void };

function OrganizerDialog({ action, album, folderId, ids, onCommand, onUploadsDone, onClose }: DialogProps) {
  const [saving, setSaving] = useState(false);
  const [failure, setFailure] = useState('');
  const submitting = useRef(false);
  const [newFolderId] = useState(() => crypto.randomUUID());
  const folder = album.folders.find(item => item.id === folderId);
  const photo = album.photos.find(item => item.id === ids[0]);
  const folderPhotos = album.photos.filter(item => item.folderId === folderId);
  const destinations = album.folders.filter(item => item.id !== folderId);
  const needsDestination = action === 'move' || (action === 'removeFolder' && folderPhotos.length > 0);
  const needsNewFolder = needsDestination && action === 'removeFolder' && destinations.length === 0;
  const hasNameField = action === 'create' || action === 'rename' || needsNewFolder;
  const [name, setName] = useState(action === 'rename' ? folder?.name ?? '' : '');
  const [caption, setCaption] = useState(photo?.caption ?? '');
  const [to, setTo] = useState('');
  const [feature, setFeature] = useState(folder?.featuredId ?? '');
  const title = actionTitle(action, ids.length);
  const id = useId();
  const fieldId = `${id}-field`;

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (submitting.current) return;
    if (hasNameField && !name.trim()) return;
    if (needsDestination && !needsNewFolder && !destinations.some(item => item.id === to)) return;
    let command: Command;
    switch (action) {
      case 'create': command = { type: 'create', id: newFolderId, name: name.trim() }; break;
      case 'rename': if (!folder) return; command = { type: 'rename', id: folder.id, name: name.trim() }; break;
      case 'caption': if (!photo) return; command = { type: 'caption', id: photo.id, caption: caption.trim() }; break;
      case 'move': if (!ids.length) return; command = { type: 'move', ids, to }; break;
      case 'removePhotos': if (!ids.length) return; command = { type: 'removePhotos', ids }; break;
      case 'pin':
      case 'unpin':
        if (!photo || folder?.slot == null) return;
        command = { type: 'feature', folderId: folder.id, id: action === 'pin' ? photo.id : null };
        break;
      case 'feature': if (!folder) return; command = { type: 'feature', folderId: folder.id, id: feature || null }; break;
      case 'removeFolder':
        if (!folder) return;
        command = { type: 'removeFolder', id: folder.id, ...(needsNewFolder ? { newFolderName: name.trim() } : needsDestination ? { to } : {}) };
        break;
      default: return;
    }
    submitting.current = true;
    setSaving(true);
    setFailure('');
    try {
      await onCommand(command);
      onClose();
    } catch (err) {
      setFailure(err instanceof Error ? err.message : 'A alteração falhou. Tente novamente.');
    } finally {
      submitting.current = false;
      setSaving(false);
    }
  }

  let submitLabel = title;
  if (action === 'rename' || action === 'caption' || action === 'feature') submitLabel = 'Salvar';
  if (action === 'removeFolder' && needsDestination) submitLabel = 'Mover fotos e excluir pasta';
  return <Modal title={title} busy={saving} onClose={onClose}>
    {action === 'upload' && folder ? <UploadForm folderId={folder.id} onUploadsDone={onUploadsDone} onBusy={setSaving} onClose={onClose}/> :
      <form className="management-form" onSubmit={submit}>
        {action === 'removeFolder' && folder && <p>{folderPhotos.length
          ? <>A pasta <strong>{folder.name}</strong> contém {countPhotos(folderPhotos.length)}. {needsNewFolder ? 'Crie uma pasta de destino para guardar as fotos.' : 'Escolha a pasta que vai receber as fotos.'}</>
          : <>A pasta <strong>{folder.name}</strong> está vazia. Deseja excluí-la?</>}</p>}
        {action === 'removePhotos' && <p>Excluir {ids.length === 1 ? <>a foto <strong>{photo?.name}</strong></> : <>as <strong>{countPhotos(ids.length)}</strong> selecionadas</>} definitivamente? O original e as versões de exibição serão apagados.</p>}
        {action === 'move' && <p>{countPhotos(ids.length)} {ids.length === 1 ? 'será movida' : 'serão movidas'} para a pasta que você escolher.</p>}
        {hasNameField && <label htmlFor={fieldId}>{needsNewFolder ? 'Nome da nova pasta de destino' : 'Nome da pasta'}
          <input id={fieldId} type="text" disabled={saving} autoFocus autoComplete="off" value={name} required onChange={event => setName(event.target.value)}/>
        </label>}
        {action === 'caption' && <label htmlFor={fieldId}>Legenda de {photo?.name}
          <textarea id={fieldId} disabled={saving} autoFocus rows={3} value={caption} onChange={event => setCaption(event.target.value)}/>
        </label>}
        {needsDestination && !needsNewFolder && <label htmlFor={fieldId}>Pasta de destino
          <select id={fieldId} disabled={saving} value={to} required onChange={event => setTo(event.target.value)}>
            <option value="" disabled>Escolha uma pasta</option>
            {destinations.map(item => <option value={item.id} key={item.id}>{item.name}</option>)}
          </select>
        </label>}
        {(action === 'pin' || action === 'unpin') && photo && folder && <>
          <img className="management-cover-preview" src={photo.thumbnail || photo.src} alt={photo.name}/>
          {action === 'pin'
            ? <p>Esta foto vai representar <strong>{folder.name}</strong> no mosaico de abertura e na capa da pasta, mesmo quando você adicionar outras fotos.</p>
            : <p>O mosaico e a capa de <strong>{folder.name}</strong> voltarão a mostrar a foto adicionada mais recentemente.</p>}
        </>}
        {action === 'feature' && <fieldset className="management-feature" disabled={saving}>
          <legend>{folder?.slot != null ? 'Mosaico de abertura e capa da pasta' : 'Imagem de capa da pasta'}</legend>
          <label className="management-auto"><input type="radio" name={id} checked={!feature} onChange={() => setFeature('')}/> Automático · foto mais recente</label>
          <div className="management-feature-list">{folderPhotos.map(item => <label key={item.id}>
            <input type="radio" name={id} checked={feature === item.id} onChange={() => setFeature(item.id)}/>
            <img src={item.thumbnail || item.src} alt="" loading="lazy"/><span>{item.name}</span>
          </label>)}</div>
        </fieldset>}
        {failure && <p className="management-error" role="alert">{failure}</p>}
        <Footer label={saving ? 'Salvando…' : submitLabel} busy={saving} onClose={onClose} danger={action === 'removePhotos' || action === 'removeFolder'}
          disabled={hasNameField && !name.trim() || needsDestination && !needsNewFolder && !to}/>
      </form>}
  </Modal>;
}

type UploadItem = {
  id: string;
  file: File;
  state: 'ready' | 'uploading' | 'done' | 'failed';
  error?: string;
};

function UploadForm({ folderId, onUploadsDone, onBusy, onClose }: {
  folderId: string;
  onUploadsDone?: () => Promise<void>;
  onBusy: (value: boolean) => void;
  onClose: () => void;
}) {
  const [items, setItems] = useState<UploadItem[]>([]);
  const [busy, setBusy] = useState(false);
  const processing = useRef(false);
  const mounted = useRef(true);
  const id = useId();
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);

  function patch(item: UploadItem, change: Partial<UploadItem>) {
    if (mounted.current) setItems(rows => rows.map(row => row.id === item.id ? { ...row, ...change } : row));
  }

  async function send(batch: UploadItem[]) {
    if (processing.current || !batch.length) return;
    processing.current = true;
    setBusy(true);
    onBusy(true);
    const succeeded = new Set<string>();
    try {
      for (const item of batch) {
        if (!mounted.current) break;
        patch(item, { state: 'uploading', error: undefined });
        try {
          await uploadPhoto(folderId, item.file, item.id);
          succeeded.add(item.id);
          patch(item, { state: 'done' });
        } catch (err) {
          const error = err instanceof Error ? err.message : 'O envio falhou. Tente novamente.';
          patch(item, { state: 'failed', error });
        }
      }
      if (succeeded.size && onUploadsDone) await onUploadsDone();
      if (mounted.current && items.every(item => item.state === 'done' || succeeded.has(item.id))) onClose();
    } finally {
      processing.current = false;
      if (mounted.current) { setBusy(false); onBusy(false); }
    }
  }

  const ready = items.filter(item => item.state === 'ready');
  const failed = items.filter(item => item.state === 'failed');
  const done = items.filter(item => item.state === 'done').length;
  return <form className="management-form" onSubmit={event => { event.preventDefault(); void send(ready); }}>
    <p>JPG, PNG ou WebP. Até 50 MB por foto.</p>
    <input id={id} className="management-file-input" type="file" multiple accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp"
      aria-label="Escolher arquivos" disabled={busy} onChange={event => {
        const additions: UploadItem[] = Array.from(event.currentTarget.files ?? [], file => ({
          file, id: crypto.randomUUID(), state: 'ready',
        }));
        event.currentTarget.value = '';
        setItems(rows => [...rows, ...additions]);
      }}/>
    <label className="management-file-picker" htmlFor={id}>Escolher arquivos</label>
    {(busy || done > 0) && <span className="management-upload-status" role="status">{busy ? 'Enviando fotos… ' : ''}
      {done > 0 && `${countPhotos(done)} adicionada${done === 1 ? '' : 's'}.`}
    </span>}
    {items.length > 0 && <ul className="management-upload-list">{items.map(item => <li key={item.id}>
      <span>{item.file.name}</span>
      <small data-error={item.state === 'failed'}>{item.error || ({
        ready: 'Pronta', uploading: 'Enviando…', done: 'Adicionada', failed: 'Falha no envio',
      })[item.state]}</small>
      {item.state === 'failed' && <button type="button" disabled={busy} onClick={() => void send([item])}>Tentar novamente</button>}
    </li>)}</ul>}
    {failed.length > 0 && ready.length === 0
      ? <div className="management-footer"><button type="button" className="management-secondary" disabled={busy} onClick={onClose}>Concluir</button>
        {failed.length > 1 && <button type="button" className="management-primary" disabled={busy} onClick={() => void send(failed)}>Repetir envios com falha</button>}
      </div>
      : <Footer label={busy ? 'Enviando…' : 'Adicionar fotos'} onClose={onClose} busy={busy} disabled={!ready.length}/>}
  </form>;
}
