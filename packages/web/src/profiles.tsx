import '@fontsource/brygada-1918/600.css';
import '@fontsource/golos-text/400.css';
import '@fontsource/golos-text/600.css';
import { createRoot, hydrateRoot } from 'react-dom/client';
import { defaultDatasetLoader } from './app/datasets';
import { ProfilesIndexPage } from './app/profiles';
import { initMonitoring } from './shared/lib/init-monitoring';
import './app/global.css';

initMonitoring();

const rootElement = document.getElementById('root');
if (!rootElement) throw new Error('profiles index.html is missing #root');

defaultDatasetLoader.loadCore().then(() => {
  if (rootElement.hasChildNodes()) {
    hydrateRoot(rootElement, <ProfilesIndexPage />);
  } else {
    createRoot(rootElement).render(<ProfilesIndexPage />);
  }
});
