import { useRef, useState } from 'react';
import { emptyState, readTracker, storageKey, type TrackerState } from './model';

function load() {
  try {
    const raw = localStorage.getItem(storageKey);
    return { data: raw ? readTracker(raw) : emptyState, readable: true };
  } catch {
    return { data: emptyState, readable: false };
  }
}

export function useTracker() {
  const [initial] = useState(load);
  const [data, setData] = useState(initial.data);
  const [error, setError] = useState(initial.readable ? '' : 'Не удалось прочитать данные браузера.');
  const current = useRef(data);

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

  return { data, error, commit };
}
