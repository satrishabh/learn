import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from './App';
import { api } from './api';
import { AuthProvider, LocalAuthProvider } from './auth';
import { BASE_PATH, STATIC_SITE } from './site';
import { createStaticApi, localUser } from './staticApi';
import '@fontsource/archivo/400.css';
import '@fontsource/archivo/500.css';
import '@fontsource/archivo/600.css';
import '@fontsource/playfair-display/400.css';
import '@fontsource/playfair-display/400-italic.css';
import '@fontsource/playfair-display/600.css';
import '@fontsource/ibm-plex-mono/400.css';
import '@fontsource/ibm-plex-mono/500.css';
import './index.css';

// The GitHub Pages build answers the learner-facing calls from static files and this browser's storage.
if (STATIC_SITE) Object.assign(api, createStaticApi(BASE_PATH));

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register(`${BASE_PATH}sw.js`, { scope: BASE_PATH }).catch(() => undefined);
  });
}

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <BrowserRouter basename={BASE_PATH.replace(/\/$/, '') || undefined}>
      {STATIC_SITE ? (
        <LocalAuthProvider initialUser={localUser()}>
          <App />
        </LocalAuthProvider>
      ) : (
        <AuthProvider>
          <App />
        </AuthProvider>
      )}
    </BrowserRouter>
  </React.StrictMode>,
);
