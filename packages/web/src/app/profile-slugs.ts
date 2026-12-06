import profileSlugsEn from '@o-tempora/shared-types/src/data/profile-slugs.json';
import profileSlugsRu from '@o-tempora/shared-types/src/data/profile-slugs.ru.json';
import { getLocale } from '../shared/paraglide/runtime.js';

const SLUGS_BY_LOCALE = {
  en: new Set<string>(profileSlugsEn),
  ru: new Set<string>(profileSlugsRu),
} as const;

export function hasShippedProfile(
  slug: string,
  locale: 'en' | 'ru' = getLocale(),
): boolean {
  return SLUGS_BY_LOCALE[locale].has(slug);
}
