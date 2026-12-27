import '@fontsource/brygada-1918/600.css';
import '@fontsource/golos-text/400.css';
import '@fontsource/golos-text/600.css';
import { createRoot, hydrateRoot } from 'react-dom/client';
import { LandingPage } from './app/landing';
import { initMonitoring } from './shared/lib/init-monitoring';
import './app/global.css';

initMonitoring();

const rootElement = document.getElementById('root');
if (!rootElement) throw new Error('landing index.html is missing #root');
if (rootElement.hasChildNodes()) {
  hydrateRoot(rootElement, <LandingPage />);
} else {
  createRoot(rootElement).render(<LandingPage />);
}
