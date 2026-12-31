import { db } from './data';

const STORAGE_KEY = 'fenuasmash.mock-db.v10';

export function loadDb() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) Object.assign(db, JSON.parse(raw));
  } catch {
    return;
  }
}

export function saveDb() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(db));
  } catch {
    return;
  }
}

export function resetDb() {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    return;
  }
}

export function watchOtherTabs() {
  window.addEventListener('storage', (event) => {
    if (event.key === STORAGE_KEY) loadDb();
  });
}
