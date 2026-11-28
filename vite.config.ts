import { defineConfig } from 'vite';
import preact from '@preact/preset-vite';
import { cloudflare } from '@cloudflare/vite-plugin';

export default defineConfig({
  plugins: [preact(), cloudflare()],
  // host: true lets phones on the same Wi-Fi open the dev server for testing.
  server: { host: true },
});
