import {
  DATA_LICENSE_URL,
  GITHUB_REPO_URL,
  profilesIndexHref,
} from '../config';
import { m } from '../paraglide/messages.js';
import styles from './SiteFooter.module.css';

export interface SiteFooterProps {
  className?: string;
}

export function SiteFooter({ className }: SiteFooterProps = {}) {
  return (
    <footer
      className={className ? `${styles.footer} ${className}` : styles.footer}
    >
      <a className={styles.link} href={profilesIndexHref()}>
        {m.footerAllProfiles()}
      </a>
      <span className={styles.sep} aria-hidden="true">
        ·
      </span>
      <a
        className={styles.link}
        href={DATA_LICENSE_URL}
        target="_blank"
        rel="noreferrer"
      >
        {m.landingFooterLicense()}
      </a>
      <span className={styles.sep} aria-hidden="true">
        ·
      </span>
      <a
        className={styles.link}
        href={GITHUB_REPO_URL}
        target="_blank"
        rel="noreferrer"
      >
        {m.landingFooterSource()}
      </a>
    </footer>
  );
}
