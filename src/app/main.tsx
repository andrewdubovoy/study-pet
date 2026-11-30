import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { TrackerPage } from '@/pages/tracker';
import './styles.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode><TrackerPage /></StrictMode>,
);
