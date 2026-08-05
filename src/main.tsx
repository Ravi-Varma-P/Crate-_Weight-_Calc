import {StrictMode} from 'react';
import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';

// Handle Service Worker for PWA
if ('serviceWorker' in navigator) {
  if (import.meta.env.DEV) {
    // Unregister SW in development mode to ensure instant dev server reloads
    navigator.serviceWorker.getRegistrations().then((registrations) => {
      for (const registration of registrations) {
        registration.unregister();
      }
    });
    if ('caches' in window) {
      caches.keys().then((names) => {
        for (const name of names) {
          caches.delete(name);
        }
      });
    }
  } else {
    // Register SW in production mode
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('/sw.js').then(
        (registration) => {
          console.log('PWA ServiceWorker active with scope:', registration.scope);
        },
        (err) => {
          console.log('PWA ServiceWorker registration failed:', err);
        }
      );
    });
  }
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
