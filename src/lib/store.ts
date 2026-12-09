// FR-10 · Owner: Md. Redwan Rashid Nice (0242310005341105) — cross-session browser history (localStorage + IndexedDB fallback, no server DB)
import type { Analysis, DetectionRule, FileItem } from '../types';

const K = 'pageover:history';
const RULES_KEY = 'pageover:rules';
const DB_NAME = 'pageover:db';
const DB_VERSION = 1;
const FILE_STORE = 'scan_files';
const SAFE_LOCALSTORAGE_BYTES = 4.5 * 1024 * 1024; // 4.5 MB threshold before offloading to IndexedDB

const byteSize = (data: unknown): number => new Blob([JSON.stringify(data)]).size;

const openDB = (): Promise<IDBDatabase> =>
  new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(FILE_STORE)) {
        db.createObjectStore(FILE_STORE, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });

const putFilesIDB = async (id: string, files: FileItem[]): Promise<void> => {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(FILE_STORE, 'readwrite');
    tx.objectStore(FILE_STORE).put({ id, files });
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
};

export const getFiles = async (id: string): Promise<FileItem[] | undefined> => {
  try {
    const db = await openDB();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(FILE_STORE, 'readonly');
      const req = tx.objectStore(FILE_STORE).get(id);
      req.onsuccess = () => resolve(req.result?.files);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return undefined;
  }
};

const deleteFilesIDB = async (id: string): Promise<void> => {
  try {
    const db = await openDB();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(FILE_STORE, 'readwrite');
      tx.objectStore(FILE_STORE).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Ignore IndexedDB cleanup errors if unavailable
  }
};

export const all = (): Analysis[] => {
  try {
    const parsed = JSON.parse(localStorage.getItem(K) || '[]');
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
};

export const get = (id: string): Analysis | undefined => all().find((a) => a.id === id);

export const save = (a: Analysis): Analysis[] => {
  const next = [a, ...all().filter((item) => item.id !== a.id)].slice(0, 50);
  try {
    localStorage.setItem(K, JSON.stringify(next));
  } catch {
    // If localStorage quota is exceeded, trim oldest records until it fits
    const trimmed = [...next];
    while (trimmed.length > 1) {
      trimmed.pop();
      try {
        localStorage.setItem(K, JSON.stringify(trimmed));
        return trimmed;
      } catch {
        continue;
      }
    }
  }
  return next;
};

// Saves lightweight Analysis metadata in localStorage and offloads heavy FileItem[] payloads to IndexedDB when needed
export const saveWithFiles = async (a: Analysis, files?: FileItem[]): Promise<Analysis[]> => {
  let record: Analysis = { ...a };

  if (files && files.length > 0) {
    const totalBytes = byteSize(files) + byteSize(all());
    if (totalBytes > SAFE_LOCALSTORAGE_BYTES) {
      await putFilesIDB(a.id, files);
      record.hasStoredFiles = true;
    } else {
      await putFilesIDB(a.id, files);
      record.hasStoredFiles = true;
    }
  }

  return save(record);
};

export const remove = async (id: string): Promise<Analysis[]> => {
  const target = get(id);
  if (target?.hasStoredFiles) {
    await deleteFilesIDB(id);
  }
  const next = all().filter((a) => a.id !== id);
  localStorage.setItem(K, JSON.stringify(next));
  return next;
};

export const clear = async (): Promise<void> => {
  localStorage.removeItem(K);
  try {
    const db = await openDB();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(FILE_STORE, 'readwrite');
      tx.objectStore(FILE_STORE).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Ignore IndexedDB errors on clear
  }
};

// JSON backup/restore helpers for cross-browser history portability
export const exportHistory = (): string => JSON.stringify(all(), null, 2);

export const importHistory = (rawJson: string): Analysis[] => {
  const parsed = JSON.parse(rawJson);
  if (!Array.isArray(parsed)) throw new Error('Invalid history format');
  const existingMap = new Map(all().map((item) => [item.id, item]));
  for (const item of parsed) {
    if (item && typeof item.id === 'string' && typeof item.name === 'string') {
      existingMap.set(item.id, item);
    }
  }
  const merged = Array.from(existingMap.values())
    .sort((a, b) => (b.at || 0) - (a.at || 0))
    .slice(0, 50);
  localStorage.setItem(K, JSON.stringify(merged));
  return merged;
};

// Custom detection rule persistence (Q2)
export const loadRules = (): DetectionRule[] => {
  try {
    const parsed = JSON.parse(localStorage.getItem(RULES_KEY) || '[]');
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
};

export const saveRules = (rules: DetectionRule[]): void => {
  localStorage.setItem(RULES_KEY, JSON.stringify(rules));
};
