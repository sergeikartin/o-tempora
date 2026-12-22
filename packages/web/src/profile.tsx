import '@fontsource/archivo/400.css';
import '@fontsource/archivo/600.css';
import '@fontsource/archivo/700.css';
import '@fontsource/fraunces/600.css';
import { createRoot } from 'react-dom/client';
import { localeDatasetsPromise } from './app/locale-datasets';
import { ProfilePageApp } from './app/profile';
import { initMonitoring } from './shared/lib/init-monitoring';
import './app/global.css';

initMonitoring();

const rootElement = document.getElementById('root');
if (!rootElement) throw new Error('profile index.html is missing #root');

localeDatasetsPromise.then(() => {
  createRoot(rootElement).render(<ProfilePageApp />);
});
