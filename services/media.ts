/**
 * Medios cargados por el adulto (videos de la rutina y canciones de alarma).
 * Se guardan solo en este celular, en IndexedDB. Son pesados, así que no viajan en los backups.
 */

const DB_NAME = 'nappy_media';
const STORE = 'files';

export interface StoredMedia {
  blob: Blob;
  name: string;
  type: string;
  createdAt: number;
}

/** Tamaño máximo por archivo (los celulares tienen poco espacio para sitios web). */
export const MAX_MEDIA_BYTES = 60 * 1024 * 1024;

const open = (): Promise<IDBDatabase> =>
  new Promise((resolve, reject) => {
    const r = indexedDB.open(DB_NAME, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(STORE);
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });

const run = async <T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> => {
  const db = await open();
  try {
    return await new Promise<T>((resolve, reject) => {
      const t = db.transaction(STORE, mode);
      const req = fn(t.objectStore(STORE));
      let result: T;
      req.onsuccess = () => { result = req.result; };
      t.oncomplete = () => resolve(result);
      t.onerror = () => reject(t.error ?? req.error);
      t.onabort = () => reject(t.error ?? new Error('Transacción cancelada'));
    });
  } finally {
    db.close();
  }
};

const newId = () => `m-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

/** Guarda un archivo y devuelve su id. */
export const saveMedia = async (file: Blob, name: string): Promise<string> => {
  if (file.size > MAX_MEDIA_BYTES) throw new Error('El archivo es demasiado grande.');
  const id = newId();
  const item: StoredMedia = { blob: file, name, type: file.type, createdAt: Date.now() };
  await run('readwrite', s => s.put(item, id));
  return id;
};

export const getMedia = async (id: string): Promise<StoredMedia | null> => {
  try {
    const got = await run<StoredMedia | undefined>('readonly', s => s.get(id) as IDBRequest<StoredMedia | undefined>);
    return got ?? null;
  } catch {
    return null;
  }
};

export const deleteMedia = async (id: string): Promise<void> => {
  try {
    await run('readwrite', s => s.delete(id));
  } catch {
    /* ya no estaba */
  }
};

/** Borra todos los medios (al borrar todos los datos). */
export const wipeMedia = (): void => {
  try { indexedDB.deleteDatabase(DB_NAME); } catch { /* sin IndexedDB */ }
};
