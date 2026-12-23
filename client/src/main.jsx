import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.jsx';
import './styles.css';

import { LOCAL_MODE } from './lib/store.js';

// The standalone (no-server) build runs where service workers aren't available.
if (!LOCAL_MODE) import('virtual:pwa-register').then(({ registerSW }) => registerSW({ immediate: true }));

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
