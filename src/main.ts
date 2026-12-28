import '@fontsource/chakra-petch/latin-400.css';
import '@fontsource/chakra-petch/latin-500.css';
import '@fontsource/chakra-petch/latin-600.css';
import '@fontsource/chakra-petch/latin-700.css';
import '@fontsource/ibm-plex-mono/latin-400.css';
import '@fontsource/ibm-plex-mono/latin-500.css';
import '@fontsource/ibm-plex-mono/latin-600.css';
import './style.css';
import './hud.css';
import { App } from './app';

const root = document.getElementById('app');
if (root) {
  new App(root);
}

// Built site only (dev serves /src/main.ts): add the service worker for install and offline play.
const built = !!document.querySelector('script[type="module"][src^="/assets/"]');
if (built && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => { /* offline caching is optional */ });
  });
}
