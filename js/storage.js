import { STARTER_PIECES } from './starter-pieces.js';

const DB_NAME = 'PracticeAppDB';
const DB_VERSION = 1;

function openDB() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains('pieces')) {
        db.createObjectStore('pieces', { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains('settings')) {
        db.createObjectStore('settings', { keyPath: 'key' });
      }
      if (!db.objectStoreNames.contains('scores')) {
        db.createObjectStore('scores', { keyPath: 'id', autoIncrement: true });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function withStore(storeName, mode, fn) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, mode);
    const store = tx.objectStore(storeName);
    const result = fn(store);
    tx.oncomplete = () => resolve(result?.result);
    tx.onerror = () => reject(tx.error);
  });
}

export async function ensureStarterPieces() {
  const existing = await getAllPieces();
  const byId = new Map(existing.map((p) => [p.id, p]));
  let changed = false;
  for (const piece of STARTER_PIECES) {
    const cur = byId.get(piece.id);
    if (!cur || (piece.version || 1) > (cur.version || 1)) {
      await savePiece(piece);
      changed = true;
    }
  }
  return changed ? getAllPieces() : existing;
}

export async function getAllPieces() {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('pieces', 'readonly');
    const req = tx.objectStore('pieces').getAll();
    req.onsuccess = () => resolve(req.result || []);
    req.onerror = () => reject(req.error);
  });
}

export async function savePiece(piece) {
  const record = {
    ...piece,
    id: piece.id || `piece-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    updatedAt: Date.now(),
  };
  await withStore('pieces', 'readwrite', (store) => store.put(record));
  return record;
}

export async function deletePiece(id) {
  await withStore('pieces', 'readwrite', (store) => store.delete(id));
}

export async function getSetting(key, fallback = null) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('settings', 'readonly');
    const req = tx.objectStore('settings').get(key);
    req.onsuccess = () => resolve(req.result ? req.result.value : fallback);
    req.onerror = () => reject(req.error);
  });
}

export async function setSetting(key, value) {
  await withStore('settings', 'readwrite', (store) => store.put({ key, value }));
}

export async function saveScore(entry) {
  await withStore('scores', 'readwrite', (store) =>
    store.add({ ...entry, timestamp: Date.now() })
  );
}

export async function getAllScores() {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('scores', 'readonly');
    const req = tx.objectStore('scores').getAll();
    req.onsuccess = () => {
      const list = (req.result || []).sort((a, b) => b.timestamp - a.timestamp);
      resolve(list);
    };
    req.onerror = () => reject(req.error);
  });
}

export async function clearScores() {
  await withStore('scores', 'readwrite', (store) => store.clear());
}

export async function getBestScore(pieceId) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('scores', 'readonly');
    const req = tx.objectStore('scores').getAll();
    req.onsuccess = () => {
      const matching = (req.result || []).filter((s) => s.pieceId === pieceId);
      if (!matching.length) return resolve(null);
      const best = matching.reduce((a, b) => (b.accuracy > a.accuracy ? b : a));
      resolve(best);
    };
    req.onerror = () => reject(req.error);
  });
}
