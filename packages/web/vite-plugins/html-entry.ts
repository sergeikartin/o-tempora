export type EntryLocale = 'en' | 'ru';
export type EntryKind = 'landing' | 'timeline' | 'profile' | 'entry';

export function htmlEntry(path: string): {
  locale: EntryLocale;
  kind: EntryKind;
} {
  return {
    locale: path.startsWith('/ru/') ? 'ru' : 'en',
    kind: path.includes('/timeline/')
      ? 'timeline'
      : path.includes('/profile/')
        ? 'profile'
        : path.includes('/entry/')
          ? 'entry'
          : 'landing',
  };
}
