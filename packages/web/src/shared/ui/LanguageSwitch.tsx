import { m } from '../paraglide/messages.js';
import { getLocale } from '../paraglide/runtime.js';
import styles from './LanguageSwitch.module.css';

export interface LanguageSwitchProps {
  href: string;
  className?: string;
}

const LOCALES = [
  { code: 'en', label: 'EN', nativeName: 'English' },
  { code: 'ru', label: 'RU', nativeName: 'Русский' },
] as const;

export function LanguageSwitch({ href, className }: LanguageSwitchProps) {
  const currentLocale = getLocale();
  const rootClassName = className
    ? `${styles.languageSwitch} ${className}`
    : styles.languageSwitch;

  return (
    <nav className={rootClassName} aria-label={m.languageSwitchAriaLabel()}>
      {LOCALES.map(({ code, label, nativeName }, index) => {
        const isCurrent = code === currentLocale;
        return (
          <span key={code} className={styles.item}>
            {index > 0 && (
              <span className={styles.separator} aria-hidden="true">
                /
              </span>
            )}
            {isCurrent ? (
              <span
                className={styles.current}
                aria-current="true"
                lang={code}
                title={nativeName}
              >
                <span className={styles.currentLabel}>{label}</span>
              </span>
            ) : (
              <a
                className={styles.link}
                href={href}
                lang={code}
                hrefLang={code}
                aria-label={`${label} — ${nativeName}`}
                title={nativeName}
                data-switch-language
              >
                {label}
              </a>
            )}
          </span>
        );
      })}
    </nav>
  );
}
