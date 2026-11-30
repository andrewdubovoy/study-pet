import { useEffect, useState } from 'react';

type Theme = 'light' | 'dark';
const themeKey = 'hvostiki-theme';
const systemQuery = '(prefers-color-scheme: dark)';

function storedTheme(): Theme | null {
  try {
    const value = localStorage.getItem(themeKey);
    if (value === 'light' || value === 'dark') return value;
  } catch {
    // The theme can still follow the operating system.
  }
  return null;
}

export function ThemeToggle() {
  const [preference, setPreference] = useState(storedTheme);
  const [systemDark, setSystemDark] = useState(() => matchMedia(systemQuery).matches);
  const dark = preference ? preference === 'dark' : systemDark;

  useEffect(() => {
    const query = matchMedia(systemQuery);
    const update = () => setSystemDark(query.matches);
    query.addEventListener('change', update);
    return () => query.removeEventListener('change', update);
  }, []);

  useEffect(() => {
    document.documentElement.dataset.theme = dark ? 'dark' : 'light';
    document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')?.setAttribute('content', dark ? '#201721' : '#fbe8eb');
  }, [dark]);

  function toggle() {
    const next = dark ? 'light' : 'dark';
    setPreference(next);
    try { localStorage.setItem(themeKey, next); }
    catch { /* Keep the preference for this session. */ }
  }

  return <button className="theme-toggle" type="button" aria-pressed={dark} onClick={toggle}>
    <span className="theme-icon" aria-hidden="true">☾</span> Тёмная тема
  </button>;
}
