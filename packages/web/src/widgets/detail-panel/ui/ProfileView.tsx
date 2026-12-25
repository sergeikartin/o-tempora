import { useEffect, useRef } from 'react';
import { formatKeyMomentDate } from '../../../shared/lib/date';
import {
  isKeyMomentSpan,
  type ProfileAnchor,
} from '../../../shared/lib/entity';
import { scrollIntoViewRespectingMotion } from '../../../shared/lib/motion';
import { m } from '../../../shared/paraglide/messages.js';
import { RichText } from '../../../shared/ui';
import type {
  ProfileBody,
  ResolvedConnection,
} from '../model/use-detail-panel-content';
import styles from './ProfileView.module.css';

interface ProfileViewProps {
  profile: ProfileBody;
  color: string;
  connections: readonly ResolvedConnection[];
  // Accented and scrolled into view on arrival; ignored when it names nothing
  // in this Profile.
  anchor?: ProfileAnchor;
  onOpenConnection: (slug: string) => void;
}

function SourceLink({ url }: { url?: string }) {
  if (!url) return null;
  return (
    <a
      className={styles.sourceLink}
      href={url}
      target="_blank"
      rel="noopener noreferrer"
    >
      {m.profileSourceLink()}
    </a>
  );
}

export function ProfileView({
  profile,
  color,
  connections,
  anchor,
  onOpenConnection,
}: ProfileViewProps) {
  const anchoredRef = useRef<HTMLLIElement>(null);
  const isAnchored = (kind: ProfileAnchor['kind'], index: number) =>
    anchor?.kind === kind && anchor.index === index + 1;

  useEffect(() => {
    if (!anchor) return;
    scrollIntoViewRespectingMotion(anchoredRef.current);
  }, [anchor]);

  return (
    <div className={styles.profile}>
      <p className={styles.overview}>
        <RichText text={profile.overview} />
      </p>

      {profile.keyMoments.length > 0 && (
        <section className={styles.section}>
          <h3 className={styles.heading}>{m.profileKeyMomentsHeading()}</h3>
          <ol className={styles.moments}>
            {profile.keyMoments.map((moment, index) => (
              <li
                key={moment.date + moment.title}
                ref={isAnchored('moment', index) ? anchoredRef : undefined}
                className={styles.moment}
                data-anchored={isAnchored('moment', index) || undefined}
              >
                <span
                  className={
                    isKeyMomentSpan(moment) ? styles.spanMark : styles.pointMark
                  }
                  data-mark-kind={isKeyMomentSpan(moment) ? 'span' : 'point'}
                  style={{ background: color }}
                  aria-hidden="true"
                />
                <p className={styles.momentDate}>
                  {formatKeyMomentDate(moment.date)}
                </p>
                <h4 className={styles.momentTitle}>{moment.title}</h4>
                <p className={styles.momentText}>
                  <RichText text={moment.text} />
                </p>
                <SourceLink url={moment.sourceUrl} />
              </li>
            ))}
          </ol>
        </section>
      )}

      {profile.interestingFacts.length > 0 && (
        <section className={styles.section}>
          <h3 className={styles.heading}>
            {m.profileInterestingFactsHeading()}
          </h3>
          <ul className={styles.facts}>
            {profile.interestingFacts.map((fact, index) => (
              <li
                key={fact.text}
                ref={isAnchored('fact', index) ? anchoredRef : undefined}
                className={styles.fact}
                data-anchored={isAnchored('fact', index) || undefined}
              >
                {fact.isLegend && (
                  <span className={styles.legendBadge}>
                    {m.profileLegendBadge()}
                  </span>
                )}
                <p className={styles.factText}>
                  <RichText text={fact.text} />
                </p>
                <SourceLink url={fact.sourceUrl} />
              </li>
            ))}
          </ul>
        </section>
      )}

      {connections.length > 0 && (
        <section className={styles.section}>
          <h3 className={styles.heading}>{m.profileConnectionsHeading()}</h3>
          <ul className={styles.connections}>
            {connections.map((connection) => (
              <li key={connection.slug}>
                <button
                  type="button"
                  className={styles.connection}
                  onClick={() => onOpenConnection(connection.slug)}
                >
                  <span
                    className={styles.swatch}
                    style={{ background: connection.color }}
                    aria-hidden="true"
                  />
                  <span className={styles.connectionText}>
                    <span className={styles.connectionHead}>
                      <span className={styles.connectionName}>
                        {connection.name}
                      </span>
                    </span>
                    <span className={styles.connectionReason}>
                      {connection.reason}
                    </span>
                  </span>
                  <span className={styles.chevron} aria-hidden="true">
                    ›
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
