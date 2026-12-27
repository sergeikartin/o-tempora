import '@fontsource/brygada-1918/600.css';
import '@fontsource/golos-text/400.css';
import '@fontsource/golos-text/600.css';
import '@fontsource/golos-text/700.css';
import { createRoot } from 'react-dom/client';
import { defaultDatasetLoader } from './app/datasets';
import { ProfilePageApp } from './app/profile';
import { initMonitoring } from './shared/lib/init-monitoring';
import './app/global.css';

initMonitoring();

const rootElement = document.getElementById('root');
if (!rootElement) throw new Error('profile index.html is missing #root');

defaultDatasetLoader.loadCore().then(() => {
  createRoot(rootElement).render(<ProfilePageApp />);
});
