import '@fontsource/brygada-1918/600.css';
import '@fontsource/golos-text/400.css';
import '@fontsource/golos-text/600.css';
import '@fontsource/golos-text/700.css';
import { createRoot, hydrateRoot } from 'react-dom/client';
import { defaultDatasetLoader } from './app/datasets';
import { ProfilePageApp, parseProfileSlugFromPathname } from './app/profile';
import { defaultEntityContentStore } from './shared/api';
import { isEntryPathname } from './shared/config';
import { initMonitoring } from './shared/lib/init-monitoring';
import { getLocale } from './shared/paraglide/runtime.js';
import './app/global.css';

initMonitoring();

const rootElement = document.getElementById('root');
if (!rootElement) throw new Error('profile index.html is missing #root');

// Prerendered Profile Pages already contain the core + profile markup in #root.
// Wait for both `marks.core` and the entity's profile JSON before hydrating so
// the initial client render matches the static HTML without a loading flash.
const isEntry = isEntryPathname(window.location.pathname);
const slug = isEntry
  ? ''
  : parseProfileSlugFromPathname(window.location.pathname);

if (!isEntry && slug && rootElement.hasChildNodes()) {
  const locale = getLocale();
  Promise.all([
    defaultDatasetLoader.loadCore(),
    defaultEntityContentStore.loadProfile(locale, slug).catch(() => null),
  ]).then(([, profile]) => {
    if (profile) {
      hydrateRoot(rootElement, <ProfilePageApp />);
    } else {
      createRoot(rootElement).render(<ProfilePageApp />);
    }
  });
} else {
  defaultDatasetLoader.loadCore().then(() => {
    createRoot(rootElement).render(<ProfilePageApp />);
  });
}
