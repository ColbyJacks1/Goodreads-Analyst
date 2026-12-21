// Runs a TypeScript script from this repo with the same setup the app uses:
// .env files loaded the way Next loads them, the "@" path alias, and the
// server-only guard turned off (it only works inside Next).
//
//   node scripts/run-ts.mjs scripts/eval-prompts.ts --feature roast

import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createJiti } from 'jiti';
import nextEnv from '@next/env';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
nextEnv.loadEnvConfig(root, true, { info: () => {}, error: console.error });

const jiti = createJiti(import.meta.url, {
  alias: {
    '@': root,
    'server-only': path.join(root, 'tests/stubs/empty.ts'),
  },
});

const script = process.argv[2];
if (!script) {
  console.error('Usage: node scripts/run-ts.mjs <script.ts> [args]');
  process.exit(1);
}
await jiti.import(path.resolve(root, script));
