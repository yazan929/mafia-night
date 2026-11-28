// Deploys the short address, https://ogsmafia.pages.dev (see pages/wrangler.jsonc).
// Run it after the Worker deploy (`npm run deploy` does both).
import { execSync } from 'node:child_process';
import { rmSync } from 'node:fs';

// The Vite build leaves .wrangler/deploy/config.json pointing Wrangler at the Worker's
// generated config, and Pages refuses to deploy while it's there. The next build writes it again.
rmSync('.wrangler/deploy/config.json', { force: true });
execSync('npx wrangler pages deploy --branch main --commit-dirty=true', { cwd: 'pages', stdio: 'inherit' });
