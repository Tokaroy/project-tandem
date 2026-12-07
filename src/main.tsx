import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import App from './App.tsx';
import { ErrorBoundary } from './ui/ErrorBoundary.tsx';

const fontsLink = document.getElementById('google-fonts-stylesheet');
if (fontsLink instanceof HTMLLinkElement && fontsLink.media === 'print') {
  const activateFonts = () => {
    fontsLink.media = 'all';
  };
  if (fontsLink.sheet) {
    activateFonts();
  } else {
    fontsLink.addEventListener('load', activateFonts, { once: true });
  }
}

const rootElement = document.getElementById('root');
if (rootElement) {
  createRoot(rootElement).render(
    <StrictMode>
      <ErrorBoundary variant="app">
        <App />
      </ErrorBoundary>
    </StrictMode>
  );
}

if ('serviceWorker' in navigator && window.location.protocol === 'https:') {
  const registerSw = () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {});
  };
  if (document.readyState === 'complete') {
    registerSw();
  } else {
    window.addEventListener('load', registerSw, { once: true });
  }
}
