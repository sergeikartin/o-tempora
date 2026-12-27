import { DATA_LICENSE_URL, GITHUB_REPO_URL } from '../../../shared/config';
import { m } from '../../../shared/paraglide/messages.js';
import { ModalPanel } from '../../../shared/ui';
import styles from './HelpPanel.module.css';

interface HelpPanelProps {
  isOpen: boolean;
  onClose: () => void;
}

export function HelpPanel({ isOpen, onClose }: HelpPanelProps) {
  const entries = [
    { term: m.helpTravelTerm(), description: m.helpTravelBody() },
    { term: m.helpMarksTerm(), description: m.helpMarksBody() },
    { term: m.helpColorsTerm(), description: m.helpColorsBody() },
    { term: m.helpDetailsTerm(), description: m.helpDetailsBody() },
    { term: m.helpKeysTerm(), description: m.helpKeysBody() },
  ];
  return (
    <ModalPanel
      isOpen={isOpen}
      onClose={onClose}
      heading={m.helpHeading()}
      closeButtonAriaLabel={m.closeHelpAriaLabel()}
    >
      <section className={styles.section}>
        <h3 className={styles.sectionHeading}>{m.helpHowToReadHeading()}</h3>
        <dl className={styles.list}>
          {entries.map(({ term, description }) => (
            <div key={term} className={styles.entry}>
              <dt className={styles.term}>{term}</dt>
              <dd className={styles.description}>{description}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section className={styles.aboutSection}>
        <h3 className={styles.sectionHeading}>{m.aboutHeading()}</h3>
        <p className={styles.body}>{m.aboutSummary()}</p>
        <div className={styles.links}>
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
        </div>
      </section>
    </ModalPanel>
  );
}
