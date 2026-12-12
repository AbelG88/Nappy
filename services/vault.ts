import { AppData } from '../types';
import {
  EncryptedBlob,
  PBKDF2_ITERATIONS,
  blobSalt,
  decryptWithKey,
  deriveKey,
  encryptWithKey,
  isEncryptedBlob,
  randomBytes,
} from './crypto';
import { parseBackup, storageService } from './storage';
import { wipeMedia } from './media';

/** La llave del dispositivo ya no existe (el navegador borró los datos del sitio). */
export class DeviceKeyMissingError extends Error {
  constructor() {
    super('La llave del dispositivo no está disponible.');
    this.name = 'DeviceKeyMissingError';
  }
}

/**
 * Bóveda local: los datos viven cifrados en localStorage con una llave del dispositivo
 * (no extraíble, guardada en IndexedDB). Nappy abre directo, sin PIN.
 *
 * Las versiones anteriores permitían proteger la app con un PIN. Esa bóveda se abre una
 * última vez con el PIN y se pasa a la llave del dispositivo (`migratePinVault`).
 */

/** Bóveda con PIN de versiones anteriores (solo se lee para migrarla). */
const VAULT_KEY = 'nappy_vault_v1';
/** Bóveda sin PIN: cifrada con una llave no extraíble guardada en IndexedDB. */
const DEVICE_VAULT_KEY = 'nappy_vault_dev_v1';
const IDB_NAME = 'nappy_dk';
const PLAIN_KEYS = ['potty_tracker_v2', 'potty_tracker_v1'];

interface Session {
  key: CryptoKey;
  salt: Uint8Array;
  iter: number;
  /** Bóveda sin PIN (llave del dispositivo). */
  device?: boolean;
}

let session: Session | null = null;
let writeChain: Promise<void> = Promise.resolve();

const readBlob = (): EncryptedBlob | null => {
  try {
    const raw = localStorage.getItem(VAULT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return isEncryptedBlob(parsed) && parsed.purpose === 'vault' ? parsed : null;
  } catch {
    return null;
  }
};

const readDeviceBlob = (): EncryptedBlob | null => {
  try {
    const raw = localStorage.getItem(DEVICE_VAULT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return isEncryptedBlob(parsed) && parsed.purpose === 'vault' ? parsed : null;
  } catch {
    return null;
  }
};

export type VaultMode = 'pin' | 'device' | null;
/** 'pin' = bóveda vieja con PIN (falta migrarla); 'device' = llave del dispositivo; null = no hay datos. */
export const vaultMode = (): VaultMode => (readBlob() ? 'pin' : readDeviceBlob() ? 'device' : null);
export const vaultExists = (): boolean => vaultMode() !== null;

const openKeyDb = (): Promise<IDBDatabase> =>
  new Promise((resolve, reject) => {
    const r = indexedDB.open(IDB_NAME, 1);
    r.onupgradeneeded = () => r.result.createObjectStore('k');
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });

/** Llave AES del dispositivo (no extraíble). Con create=false devuelve null si no existe. */
const deviceKey = async (create: boolean): Promise<CryptoKey | null> => {
  const db = await openKeyDb();
  try {
    const got = await new Promise<CryptoKey | null>((resolve, reject) => {
      const q = db.transaction('k').objectStore('k').get('main');
      q.onsuccess = () => resolve((q.result as CryptoKey) ?? null);
      q.onerror = () => reject(q.error);
    });
    if (got || !create) return got;
    const key = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
    await new Promise<void>((resolve, reject) => {
      const t = db.transaction('k', 'readwrite');
      t.objectStore('k').put(key, 'main');
      t.oncomplete = () => resolve();
      t.onerror = () => reject(t.error);
    });
    return key;
  } finally {
    db.close();
  }
};

/** ¿Hay datos de versiones anteriores guardados en texto plano? */
export const hasPlainData = (): boolean => PLAIN_KEYS.some(k => localStorage.getItem(k) !== null);

export const isUnlocked = (): boolean => session !== null;


const writeBlob = async (data: AppData): Promise<void> => {
  if (!session) throw new Error('La bóveda está bloqueada.');
  const { key, salt, iter } = session;
  const blob = await encryptWithKey(key, JSON.stringify(data), 'vault', salt, iter);
  localStorage.setItem(session.device ? DEVICE_VAULT_KEY : VAULT_KEY, JSON.stringify(blob));
};

/** Crea la bóveda sin PIN (llave del dispositivo). Verifica que se pueda leer antes de dar el OK. */
export const createDeviceVault = async (data: AppData): Promise<void> => {
  const key = await deviceKey(true);
  if (!key) throw new Error('No se pudo crear la llave del dispositivo.');
  const salt = randomBytes(16);
  const previous = session;
  session = { key, salt, iter: PBKDF2_ITERATIONS, device: true };
  try {
    await writeBlob(data);
    const blob = readDeviceBlob();
    if (!blob) throw new Error('No se pudo guardar la bóveda.');
    const back = parseBackup(JSON.parse(await decryptWithKey(key, blob)));
    if (!back) throw new Error('La verificación de la bóveda falló.');
  } catch (e) {
    session = previous;
    throw e;
  }
};

/** Abre la bóveda sin PIN. Lanza DeviceKeyMissingError si el navegador borró la llave. */
export const unlockDeviceVault = async (): Promise<AppData> => {
  const blob = readDeviceBlob();
  if (!blob) throw new Error('No hay datos guardados.');
  const key = await deviceKey(false);
  if (!key) throw new DeviceKeyMissingError();
  let text: string;
  try {
    text = await decryptWithKey(key, blob);
  } catch {
    throw new DeviceKeyMissingError();
  }
  const data = parseBackup(JSON.parse(text));
  if (!data) throw new Error('Los datos guardados no tienen un formato válido.');
  session = { key, salt: blobSalt(blob), iter: blob.iter, device: true };
  return data;
};


/**
 * Migra la bóveda vieja con PIN a la llave del dispositivo, con los datos ya abiertos con el PIN.
 * La versión con PIN se borra recién después de verificar que la nueva se lee bien.
 */
export const migratePinVault = async (data: AppData): Promise<void> => {
  await writeChain;
  await createDeviceVault(data);
  localStorage.removeItem(VAULT_KEY);
  try {
    localStorage.removeItem(KIND_KEY);
    localStorage.removeItem('nappy_autolock_min');
  } catch { /* sin almacenamiento */ }
};


/** Abre la bóveda vieja con el PIN (solo para migrarla). Lanza WrongSecretError si no coincide. */
export const unlockVault = async (pin: string): Promise<AppData> => {
  const blob = readBlob();
  if (!blob) throw new Error('No hay datos guardados.');
  const salt = blobSalt(blob);
  const key = await deriveKey(pin, salt, blob.iter);
  const text = await decryptWithKey(key, blob);
  const data = parseBackup(JSON.parse(text));
  if (!data) throw new Error('Los datos guardados no tienen un formato válido.');
  session = { key, salt, iter: blob.iter };
  return data;
};


/** Guarda los datos cifrados. Las escrituras se encolan para que no se pisen entre sí. */
export const saveVault = (data: AppData): Promise<void> => {
  writeChain = writeChain.then(() => writeBlob(data)).catch(e => {
    console.error('No se pudo guardar de forma cifrada', e);
  });
  return writeChain;
};

const lockVault = (): void => {
  session = null;
};


/** Borra los datos en texto plano de versiones viejas (después de haberlos cifrado). */
export const removePlainData = (): void => {
  PLAIN_KEYS.forEach(k => localStorage.removeItem(k));
};

/** Borra todo: bóveda y cualquier copia vieja. */
export const wipeAll = (): void => {
  lockVault();
  localStorage.removeItem(VAULT_KEY);
  localStorage.removeItem(DEVICE_VAULT_KEY);
  try { indexedDB.deleteDatabase(IDB_NAME); } catch { /* sin IndexedDB */ }
  wipeMedia();
  removePlainData();
};

/** Lee lo que haya en texto plano (formato viejo) para migrarlo. */
export const loadPlainData = (): AppData => storageService.loadData();

/** Pide al navegador que no borre el almacenamiento de Nappy cuando falte espacio. */
export const requestPersistentStorage = async (): Promise<boolean> => {
  try {
    if (navigator.storage?.persist) {
      if (await navigator.storage.persisted()) return true;
      return await navigator.storage.persist();
    }
  } catch {
    /* no soportado */
  }
  return false;
};

/** Pista no sensible de versiones anteriores para elegir el teclado del PIN viejo: 'pin' (numérico) o 'text'. */
const KIND_KEY = 'nappy_secret_kind';
export const secretIsNumeric = (): boolean => {
  try { return localStorage.getItem(KIND_KEY) === 'pin'; } catch { return false; }
};
