import { DATA_LICENSE_URL, GITHUB_REPO_URL } from '../config';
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
      <p className={styles.group}>
        <span>{m.landingFooterData()}</span>
        <a
          className={styles.link}
          href={DATA_LICENSE_URL}
          target="_blank"
          rel="noreferrer"
        >
          {m.landingFooterLicense()}
        </a>
      </p>
      <p className={styles.group}>
        <span>{m.aboutMadeBy()}</span>
        <a
          className={styles.link}
          href={GITHUB_REPO_URL}
          target="_blank"
          rel="noreferrer"
        >
          {m.landingFooterSource()}
        </a>
      </p>
    </footer>
  );
}
