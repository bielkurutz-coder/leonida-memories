import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import type { FormEvent, KeyboardEvent, ReactNode } from 'react';
import { createPortal } from 'react-dom';
import type { Album, Command, Photo } from './model';
import './management.css';

type Action = 'create' | 'rename' | 'upload' | 'select' | 'move' | 'removePhotos' | 'feature' | 'caption' | 'removeFolder';
type MenuKind = 'home' | 'folder' | 'photo';
type SendCommand = (command: Command) => void;

const titles: Record<Action, string> = {
  create: 'Criar pasta', rename: 'Renomear pasta', upload: 'Adicionar fotos', select: 'Selecionar',
  move: 'Mover fotos', removePhotos: 'Excluir fotos', feature: 'Escolher destaque',
  caption: 'Editar legenda', removeFolder: 'Excluir pasta',
};
const actions: Record<MenuKind, Action[]> = {
  home: ['create'], folder: ['upload', 'select', 'feature', 'rename', 'removeFolder'],
  photo: ['caption', 'move', 'removePhotos'],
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
};

type MenuProps = ContextProps & {
  kind: MenuKind;
  photoId?: string;
  onSelectMode?: () => void;
};

export function ManagementMenu({ kind, album, folderId, photoId, onCommand, onSelectMode }: MenuProps) {
  const [isOpen, setOpen] = useState(false);
  const [action, setAction] = useState<Action | null>(null);
  const [anchor, setAnchor] = useState({ left: 0, top: 0 });
  const trigger = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const menuId = useId();
  const hasPhotos = album.photos.some(photo => photo.folderId === folderId);
  const available = actions[kind].filter(item => item !== 'select' || onSelectMode);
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
          disabled={(item === 'select' && !hasPhotos) || (item === 'move' && album.folders.length < 2)}
          data-danger={item === 'removeFolder' || item === 'removePhotos' || undefined}
          onClick={() => choose(item)}>{actionTitle(item, photoId ? 1 : 0)}</button>)}
      </div>, document.body)}
    {action && <OrganizerDialog action={action} album={album} folderId={folderId} ids={photoId ? [photoId] : []}
      onCommand={onCommand} onClose={() => { setAction(null); returnFocus(); }}/>}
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
      onClose={() => setAction(null)} onCommand={command => { onCommand(command); onCancel(); }}/>}
  </>;
}

function Modal({ title, children, onClose }: { title: string; children: ReactNode; onClose: () => void }) {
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
      if (event.target === event.currentTarget) {
        const r = event.currentTarget.getBoundingClientRect();
        if (event.clientX < r.left || event.clientX > r.right || event.clientY < r.top || event.clientY > r.bottom) onClose();
      }
    }}
    onKeyDown={event => event.stopPropagation()} onCancel={event => { event.preventDefault(); event.stopPropagation(); onClose(); }}>
    <div className="management-dialog-heading">
      <h2 id={titleId}>{title}</h2>
      <button className="management-dismiss" type="button" aria-label="Fechar diálogo" onClick={onClose}>
        <svg aria-hidden="true" width="17" height="17" viewBox="0 0 20 20" stroke="currentColor" strokeWidth="1.7">
          <path d="m4 4 12 12m0-12L4 16"/>
        </svg>
      </button>
    </div>
    {children}
  </dialog>, document.body);
}

function Footer({ label, onClose, disabled, danger }: { label: string; onClose: () => void; disabled?: boolean; danger?: boolean }) {
  return <div className="management-footer">
    <button type="button" className="management-secondary" onClick={onClose}>Cancelar</button>
    <button type="submit" className="management-primary" disabled={disabled} data-danger={danger || undefined}>{label}</button>
  </div>;
}

type DialogProps = ContextProps & { action: Action; ids: string[]; onClose: () => void };

function OrganizerDialog({ action, album, folderId, ids, onCommand, onClose }: DialogProps) {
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

  function submit(event: FormEvent) {
    event.preventDefault();
    if (hasNameField && !name.trim()) return;
    if (needsDestination && !needsNewFolder && !destinations.some(item => item.id === to)) return;
    let command: Command;
    switch (action) {
      case 'create': command = { type: 'create', name: name.trim() }; break;
      case 'rename': if (!folder) return; command = { type: 'rename', id: folder.id, name: name.trim() }; break;
      case 'caption': if (!photo) return; command = { type: 'caption', id: photo.id, caption: caption.trim() }; break;
      case 'move': if (!ids.length) return; command = { type: 'move', ids, to }; break;
      case 'removePhotos': if (!ids.length) return; command = { type: 'removePhotos', ids }; break;
      case 'feature': if (!folder) return; command = { type: 'feature', folderId: folder.id, id: feature || null }; break;
      case 'removeFolder':
        if (!folder) return;
        command = { type: 'removeFolder', id: folder.id, ...(needsNewFolder ? { newFolderName: name.trim() } : needsDestination ? { to } : {}) };
        break;
      default: return;
    }
    onCommand(command);
    onClose();
  }

  let submitLabel = title;
  if (action === 'rename' || action === 'caption' || action === 'feature') submitLabel = 'Salvar';
  if (action === 'removeFolder' && needsDestination) submitLabel = 'Mover fotos e excluir pasta';
  return <Modal title={title} onClose={onClose}>
    {action === 'upload' && folder ? <UploadForm folderId={folder.id} onCommand={onCommand} onClose={onClose}/> :
      <form className="management-form" onSubmit={submit}>
        {action === 'removeFolder' && folder && <p>{folderPhotos.length
          ? <>A pasta <strong>{folder.name}</strong> contém {countPhotos(folderPhotos.length)}. {needsNewFolder ? 'Crie uma pasta de destino para guardar as fotos.' : 'Escolha a pasta que vai receber as fotos.'}</>
          : <>A pasta <strong>{folder.name}</strong> está vazia. Deseja excluí-la?</>}</p>}
        {action === 'removePhotos' && <p>Excluir {ids.length === 1 ? <>a foto <strong>{photo?.name}</strong></> : <>as <strong>{countPhotos(ids.length)}</strong> selecionadas</>} definitivamente? O original e as versões de exibição serão apagados.</p>}
        {action === 'move' && <p>{countPhotos(ids.length)} {ids.length === 1 ? 'será movida' : 'serão movidas'} para a pasta que você escolher.</p>}
        {hasNameField && <label htmlFor={fieldId}>{needsNewFolder ? 'Nome da nova pasta de destino' : 'Nome da pasta'}
          <input id={fieldId} type="text" autoFocus autoComplete="off" value={name} required onChange={event => setName(event.target.value)}/>
        </label>}
        {action === 'caption' && <label htmlFor={fieldId}>Legenda de {photo?.name}
          <textarea id={fieldId} autoFocus rows={3} value={caption} onChange={event => setCaption(event.target.value)}/>
        </label>}
        {needsDestination && !needsNewFolder && <label htmlFor={fieldId}>Pasta de destino
          <select id={fieldId} value={to} required onChange={event => setTo(event.target.value)}>
            <option value="" disabled>Escolha uma pasta</option>
            {destinations.map(item => <option value={item.id} key={item.id}>{item.name}</option>)}
          </select>
        </label>}
        {action === 'feature' && <fieldset className="management-feature">
          <legend>Imagem de capa da pasta</legend>
          <label className="management-auto"><input type="radio" name={id} checked={!feature} onChange={() => setFeature('')}/> Automático · foto mais recente</label>
          <div className="management-feature-list">{folderPhotos.map(item => <label key={item.id}>
            <input type="radio" name={id} checked={feature === item.id} onChange={() => setFeature(item.id)}/>
            <img src={item.src} alt="" loading="lazy"/><span>{item.name}</span>
          </label>)}</div>
        </fieldset>}
        <Footer label={submitLabel} onClose={onClose} danger={action === 'removePhotos' || action === 'removeFolder'}
          disabled={hasNameField && !name.trim() || needsDestination && !needsNewFolder && !to}/>
      </form>}
  </Modal>;
}

type UploadResult = { file: File; error?: string; photo?: Photo };

async function preparePhoto(file: File, folderId: string): Promise<UploadResult> {
  if (file.size > 50_000_000) return { file, error: 'O arquivo ultrapassa 50 MB.' };
  let url: string | undefined;
  try {
    const signature = new Uint8Array(await file.slice(0, 12).arrayBuffer());
    const matches = (bytes: number[], offset = 0) => bytes.every((byte, index) => signature[index + offset] === byte);
    const valid = matches([255, 216, 255]) || matches([137, 80, 78, 71, 13, 10, 26, 10])
      || (matches([82, 73, 70, 70]) && matches([87, 69, 66, 80], 8));
    if (!valid) return { file, error: 'Escolha um arquivo JPG, PNG ou WebP.' };
    url = URL.createObjectURL(file);
    const preview = new Image();
    preview.src = url;
    await preview.decode();
    return { file, photo: { id: crypto.randomUUID(), folderId, name: file.name, caption: '',
      addedAt: new Date().toISOString(), capturedAt: null, src: url, original: url } };
  } catch {
    if (url) URL.revokeObjectURL(url);
    return { file, error: 'Não foi possível abrir esta imagem.' };
  }
}

function UploadForm({ folderId, onCommand, onClose }: { folderId: string; onCommand: SendCommand; onClose: () => void }) {
  const [results, setResults] = useState<UploadResult[]>([]);
  const [busy, setBusy] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const processing = useRef(false);
  const staged = useRef(new Set<string>());
  const active = useRef(true);
  const input = useRef<HTMLInputElement>(null);
  const id = useId();
  useEffect(() => {
    active.current = true;
    const urls = staged.current;
    return () => {
      active.current = false;
      for (const url of urls) URL.revokeObjectURL(url);
      urls.clear();
    };
  }, []);

  async function prepare(files: File[], retryIndex?: number) {
    if (processing.current || !files.length) return;
    processing.current = true;
    setBusy(true);
    const added: UploadResult[] = [];
    for (const file of files) {
      const item = await preparePhoto(file, folderId);
      if (!active.current) {
        if (item.photo) URL.revokeObjectURL(item.photo.src);
        break;
      }
      if (item.photo) staged.current.add(item.photo.src);
      added.push(item);
    }
    if (active.current) {
      setResults(previous => retryIndex === undefined ? [...previous, ...added]
        : previous.map((item, index) => index === retryIndex ? added[0] : item));
      setBusy(false);
    }
    processing.current = false;
  }

  const ready = results.flatMap(row => row.photo ? [row.photo] : []);
  function submit(event: FormEvent) {
    event.preventDefault();
    if (busy || submitted || !ready.length) return;
    onCommand({ type: 'upload', folderId, photos: ready });
    for (const photo of ready) staged.current.delete(photo.src);
    setSubmitted(true);
    if (results.every(item => item.photo)) onClose();
  }

  return <form className="management-form" onSubmit={submit}>
    <p>JPG, PNG ou WebP. Até 50 MB por foto.</p>
    {!submitted && <>
      <input ref={input} id={id} className="management-file-input" type="file" multiple accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp"
        aria-label="Escolher arquivos" disabled={busy} onChange={event => {
          const files = Array.from(event.target.files ?? []);
          event.target.value = '';
          void prepare(files);
        }}/>
      <label className="management-file-picker" htmlFor={id}>Escolher arquivos</label>
    </>}
    <span className="management-upload-status" role="status">{busy ? 'Conferindo arquivos…' : submitted ? `${countPhotos(ready.length)} adicionada${ready.length === 1 ? '' : 's'}.` : ''}</span>
    {results.length > 0 && <ul className="management-upload-list">{results.map((item, index) => <li key={index}>
      <span>{item.file.name}</span>
      <small data-error={!!item.error}>{item.error || (submitted ? 'Adicionada' : 'Pronta')}</small>
      {item.error && !submitted && <button type="button" disabled={busy} onClick={() => void prepare([item.file], index)}>Tentar novamente</button>}
    </li>)}</ul>}
    {submitted ? <div className="management-footer"><button type="button" className="management-primary" onClick={onClose}>Concluir</button></div>
      : <Footer label="Adicionar fotos" onClose={onClose} disabled={busy || !ready.length}/>}
  </form>;
}
