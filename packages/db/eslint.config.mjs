import nodeConfig from '@fin-folio/eslint-config/node';

export default [
  ...nodeConfig,
  {
    ignores: ['eslint.config.mjs', 'dist', 'drizzle', 'drizzle.config.ts', 'tsup.config.ts'],
  },
];
