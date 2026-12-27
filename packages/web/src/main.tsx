// Self-host the fonts so first paint does not depend on a third-party request.
import '@fontsource/brygada-1918/600.css';
import '@fontsource/golos-text/400.css';
import '@fontsource/golos-text/600.css';
import '@fontsource/golos-text/700.css';
import { createRoot, hydrateRoot } from 'react-dom/client';
import { App } from './app';
import { defaultDatasetLoader } from './app/datasets';
import { initMonitoring } from './shared/lib/init-monitoring';
import './app/global.css';

initMonitoring();

const rootElement = document.getElementById('root');
if (!rootElement) throw new Error('index.html is missing #root');
// The prerender has data already. Wait for the client data to avoid suspending
// during hydration and mismatching that markup. An empty root needs a fresh render.
defaultDatasetLoader.loadCore().then(() => {
  if (rootElement.hasChildNodes()) {
    hydrateRoot(rootElement, <App />);
  } else {
    createRoot(rootElement).render(<App />);
  }
});
