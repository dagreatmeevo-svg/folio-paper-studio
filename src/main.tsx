import { native } from './lib/device';
import { preferences } from './components/Profile';
import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import '@fontsource-variable/dm-sans/index.css';
import '@fontsource-variable/newsreader/index.css';
import './styles.css';
import './studio.css';
import './research.css';
import './words.css';
preferences();
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', preferences);

if (
  'serviceWorker' in navigator &&
  !native &&
  import.meta.env.PROD &&
  window.location.protocol.startsWith('http')
) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  });
}

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
