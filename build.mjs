// Builds the playable web version of 날아라 유니콘 into this folder, which is its own git repo
// published through GitHub Pages.
//
// It is the same build Google Play gets (VITE_PLATFORM=play): no Toss SDK, no ads, no in-app
// purchases, no leaderboard. Hearts refill for free instead of through a rewarded ad.
// vite's base is './', so the site works from any sub-path such as /unicornfly/.
//
// Run:  node build.mjs      then commit and push.
import { execSync } from 'node:child_process';
import { cpSync, rmSync, readdirSync, writeFileSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const game = join(here, '..', 'unicorn-flap');

console.log('building', game, 'for the web…');
execSync('npx vite build', { cwd: game, stdio: 'inherit', env: { ...process.env, VITE_PLATFORM: 'play' } });

// Clear the previous deploy, keeping the repo's own files.
const keep = new Set(['.git', '.gitignore', 'build.mjs', 'onestore-boot.js', 'README.md', '.nojekyll']);
for (const f of readdirSync(here)) if (!keep.has(f)) rmSync(join(here, f), { recursive: true, force: true });

cpSync(join(game, 'dist'), here, { recursive: true });

// ONE store registers this URL as a web game and checks that its H5 SDK loads before the game
// does, so onestore-boot.js is inlined ahead of the bundle vite emitted. Inlined, not linked:
// the SDK's import URL then sits in the page source where a check that reads the HTML can see
// it, and module scripts run in document order, which puts the SDK bridge first.
const page = join(here, 'index.html');
const html = readFileSync(page, 'utf8');
const boot = readFileSync(join(here, 'onestore-boot.js'), 'utf8');
const bundle = html.match(/<script type="module"[^>]*src="\.\/assets\/[^"]+"><\/script>/);
if (!bundle) throw new Error('could not find the game bundle script tag in index.html');
const tag = `<script type="module">\n${boot}\n    </script>`;
writeFileSync(page, html.replace(bundle[0], `${tag}\n    ${bundle[0]}`));

// Without this, GitHub Pages runs Jekyll, which skips files and folders starting with an underscore.
writeFileSync(join(here, '.nojekyll'), '');
console.log('copied dist →', here, '(+ ONE store boot module)');
