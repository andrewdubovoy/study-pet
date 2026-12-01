import { useCallback, useEffect, useRef, useState } from 'react';
import { emptyState, readTracker, storageKey, type TrackerState } from './model';

function load() {
  try {
    const raw = localStorage.getItem(storageKey);
    const data = raw ? readTracker(raw) : emptyState;
    const legacyStorage = raw && data.undo && JSON.parse(raw).undo.expiresAt === undefined ? raw : null;
    return { data, readable: true, legacyStorage };
  } catch {
    return { data: emptyState, readable: false, legacyStorage: null };
  }
}

export function useTracker() {
  const [initial] = useState(load);
  const [data, setData] = useState(initial.data);
  const [error, setError] = useState(initial.readable ? '' : 'Не удалось прочитать данные браузера.');
  const current = useRef(data);

  useEffect(() => {
    if (initial.legacyStorage === null) return;
    try {
      if (localStorage.getItem(storageKey) === initial.legacyStorage) {
        localStorage.setItem(storageKey, JSON.stringify(initial.data));
      }
    } catch { /* The in-memory timeout still applies. */ }
  }, [initial]);

  function commit(change: (data: TrackerState) => TrackerState) {
    if (!initial.readable) return null;
    const next = change(current.current);
    try {
      localStorage.setItem(storageKey, JSON.stringify(next));
    } catch {
      setError('Браузер не смог сохранить изменения. Проверьте доступ к локальному хранилищу.');
      return null;
    }
    current.current = next;
    setData(next);
    setError('');
    return next;
  }

  const expireUndo = useCallback((undo: NonNullable<TrackerState['undo']>) => {
    if (current.current.undo !== undo) return false;
    const next = { ...current.current, undo: null };
    current.current = next;
    setData(next);
    return true;
  }, []);

  return { data, error, commit, expireUndo };
}
