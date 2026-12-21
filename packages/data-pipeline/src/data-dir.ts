import path from 'node:path';

export const BUILT_DATA_DIR = path.resolve(
  import.meta.dirname,
  '..',
  'dist',
  'data',
);
