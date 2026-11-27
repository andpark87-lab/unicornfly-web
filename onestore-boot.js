// ONE store H5 Game SDK boot for 날아라 유니콘.
//
// build.mjs injects this as a module BEFORE the game bundle, so the SDK bridge is up before the
// game runs. Module scripts are deferred and execute in document order, so this runs first and
// document.body already exists.
//
// The required order is: createSDK → initializeAsync → setLoadingProgress(0–100) → startGameAsync.
// ONE store's verifier reports these as core.getConfig / core.loadingProgress / core.ready.
// The game screen must stay hidden until startGameAsync resolves, so a cover sits on top until then.
//
// Outside the ONE store app — this URL opened in a plain browser — initializeAsync RESOLVES with
// info.err instead of rejecting. The cover comes off and the game runs exactly as before.
// The SDK is imported dynamically so that a blocked or failing CDN cannot stop this file from
// running: the cover is created first and a watchdog always takes it off.

const SDK_URL = 'https://h5sdk.onestore.net/lib/v1.2.0/onestore-h5-sdk.min.js';
/** Longest the cover may stay up, whatever happens to the SDK. */
const WATCHDOG_MS = 8000;

// ---------- Cover ----------

const cover = document.createElement('div');
cover.id = 'onestore-boot';
cover.innerHTML =
  '<div class="ob-card"><div class="ob-uni">🦄</div><p>날아라 유니콘</p>' +
  '<div class="ob-track"><div class="ob-fill"></div></div></div>';
const style = document.createElement('style');
// Matches the game's own pastel title screen rather than flashing a dark panel first.
style.textContent =
  '#onestore-boot{position:fixed;inset:0;z-index:9998;display:flex;align-items:center;justify-content:center;' +
  'background:linear-gradient(#ffd9e8,#ffeef5);font-family:"Noto Sans KR",-apple-system,sans-serif}' +
  '#onestore-boot .ob-card{display:flex;flex-direction:column;align-items:center;gap:14px}' +
  '#onestore-boot .ob-uni{font-size:54px;animation:ob-bob 1.1s ease-in-out infinite}' +
  '#onestore-boot p{margin:0;font-size:17px;font-weight:700;color:#d2659a}' +
  '#onestore-boot .ob-track{width:170px;height:7px;border-radius:4px;background:#ffc2d8;overflow:hidden}' +
  '#onestore-boot .ob-fill{height:100%;width:0;background:#ff7ab0;transition:width .25s ease}' +
  '@keyframes ob-bob{0%,100%{transform:translateY(0)}50%{transform:translateY(-9px)}}' +
  '@media (prefers-reduced-motion:reduce){#onestore-boot .ob-uni{animation:none}}';
document.head.append(style);
document.body.prepend(cover);

let uncovered = false;
function uncover() {
  if (uncovered) return;
  uncovered = true;
  cover.remove();
}
const watchdog = setTimeout(() => uncover(), WATCHDOG_MS);
function finish() {
  clearTimeout(watchdog);
  uncover();
}

function fill(pct) {
  const el = cover.querySelector('.ob-fill');
  if (el) el.style.width = pct + '%';
}

// ---------- Real loading signals ----------

/** The document and every asset it pulls are in. */
const loaded = new Promise((resolve) => {
  if (document.readyState === 'complete') resolve();
  else window.addEventListener('load', resolve, { once: true });
});

/** The game has drawn its title screen — the point where it is genuinely playable. */
const titleUp = new Promise((resolve) => {
  const ready = () => document.getElementById('btn-start') && document.querySelector('canvas');
  if (ready()) return resolve();
  const obs = new MutationObserver(() => {
    if (ready()) {
      obs.disconnect();
      resolve();
    }
  });
  obs.observe(document.body, { childList: true, subtree: true });
  // The game builds its screens from the markup that is already there, so this normally
  // resolves at once; the timeout only stops a hang if the bundle fails to run.
  setTimeout(() => {
    obs.disconnect();
    resolve();
  }, 5000);
});

// ---------- Boot ----------

try {
  const { createSDK } = await import(/* @vite-ignore */ SDK_URL);
  const sdk = createSDK();

  // Lifecycle listeners must be registered before initializeAsync().
  sdk.on('pause', () => {
    // Pausing through the game's own button keeps one code path for pausing, and it is a
    // no-op unless a round is running.
    document.getElementById('btn-pause')?.click();
  });
  sdk.on('resume', () => {
    // Deliberately left to the player: coming back straight into a moving unicorn loses hearts.
    // The game's pause screen is already up with its own resume button.
  });
  sdk.on('exit', () => {
    // Progress is written to storage as it happens, so there is nothing to flush here.
  });
  // Must answer synchronously; the app waits 200 ms. false → the app shows its own exit prompt.
  sdk.onBackPressed(() => false);

  const info = await sdk.initializeAsync();
  if (info.err) {
    // A plain browser, not the ONE store app. Expected, and not an error.
    console.info('[onestore] running without the SDK:', info.err);
    finish();
  } else {
    // Only non-zero values: the stylesheet already falls back to env(safe-area-inset-*), and
    // writing 0px over that would undo the notch padding on a phone the SDK reports nothing for.
    if (info.safeArea) {
      const r = document.documentElement.style;
      if (info.safeArea.top > 0) r.setProperty('--safe-top', info.safeArea.top + 'px');
      if (info.safeArea.bottom > 0) r.setProperty('--safe-bottom', info.safeArea.bottom + 'px');
    }
    fill(15);
    sdk.setLoadingProgress(15);
    await loaded;
    fill(60);
    sdk.setLoadingProgress(60);
    await titleUp;
    fill(100);
    sdk.setLoadingProgress(100);
    await sdk.startGameAsync();
    finish();
  }
} catch (e) {
  console.warn('[onestore] SDK boot failed, playing without it:', e && (e.reason || e.message));
  finish();
}
