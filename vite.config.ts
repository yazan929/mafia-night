import { defineConfig } from 'vite';
import preact from '@preact/preset-vite';
import { cloudflare } from '@cloudflare/vite-plugin';

// Every build gets an id. The page knows its own, and /version.json always has the newest,
// so open phones can tell when a new version has been deployed (see src/client/update.ts).
const BUILD_ID = process.env.NODE_ENV === 'production' || process.argv.includes('build') ? Date.now().toString(36) : 'dev';

export default defineConfig({
  define: { __BUILD_ID__: JSON.stringify(BUILD_ID) },
  plugins: [
    preact(),
    cloudflare(),
    {
      name: 'version-json',
      apply: 'build',
      generateBundle() {
        const env = (this as unknown as { environment?: { name: string } }).environment;
        if (env && env.name !== 'client') return;
        this.emitFile({ type: 'asset', fileName: 'version.json', source: JSON.stringify({ build: BUILD_ID }) });
      },
    },
  ],
  // host: true lets phones on the same Wi-Fi open the dev server for testing.
  server: { host: true },
});
