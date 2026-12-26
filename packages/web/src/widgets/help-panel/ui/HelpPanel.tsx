import { CODE_LICENSE_URL, DATA_LICENSE_URL } from '../../../shared/config';
import { m } from '../../../shared/paraglide/messages.js';
import { ModalPanel } from '../../../shared/ui';
import styles from './HelpPanel.module.css';

interface HelpPanelProps {
  isOpen: boolean;
  onClose: () => void;
}

// Citations stay in their original (untranslated) form across locales, same
// convention as the DOI/author string in LICENSE-DATA.md.
const PANTHEON_CITATION =
  'Yu, A. Z., et al. (2016). Pantheon 1.0, a manually verified dataset of globally famous biographies. Scientific Data 2:150075.';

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
        <p className={styles.aboutLead}>{m.aboutDescription()}</p>
        <p className={styles.body}>{m.aboutMadeBy()}</p>

        <h4 className={styles.subHeading}>{m.aboutDataHeading()}</h4>
        <p className={styles.body}>{m.aboutDataPeopleBody()}</p>
        <p className={styles.citation}>{PANTHEON_CITATION}</p>
        <p className={styles.body}>{m.aboutDataEventsBody()}</p>
        <a
          className={styles.link}
          href={DATA_LICENSE_URL}
          target="_blank"
          rel="noreferrer"
        >
          {m.aboutViewDataLicense()}
        </a>

        <h4 className={styles.subHeading}>{m.aboutCodeHeading()}</h4>
        <p className={styles.body}>{m.aboutCodeBody()}</p>
        <a
          className={styles.link}
          href={CODE_LICENSE_URL}
          target="_blank"
          rel="noreferrer"
        >
          {m.aboutViewOnGithub()}
        </a>
      </section>
    </ModalPanel>
  );
}
