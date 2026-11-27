// ONE store H5 Game SDK boot for 날아라 유니콘.
//
// build.mjs inlines this INTO index.html as a type=module script, placed before the game
// bundle. (No literal script tags in these comments: inside an inlined script the HTML parser
// treats them as markup.) Two reasons it is inlined rather than linked:
//  - ONE store's guide says to load the SDK "게임 문서의 최상위에서 type=module 스크립트로,
//    게임 코드보다 먼저". Inlining puts the SDK URL in the page source itself, so a check that
//    reads the HTML finds it — a linked file hides it one level down.
//  - The import is static, exactly as the official sample, and there is no top-level await,
//    so the module also parses in older WebViews.
// If the CDN is unreachable the module never runs, which means no cover is ever added and the
// game simply plays: failing open is the point.
//
// Required order: createSDK → initializeAsync → setLoadingProgress(0–100) → startGameAsync.
// ONE store's verifier reports these as core.getConfig / core.loadingProgress / core.ready,
// and wants the game screen revealed only after core.ready.
//
// Outside the ONE store app, initializeAsync RESOLVES with info.err (it does not reject):
// the cover comes off and the game runs untouched.
import { createSDK } from 'https://h5sdk.onestore.net/lib/v1.2.0/onestore-h5-sdk.min.js';

/** Longest the cover may stay up, whatever happens next. */
var WATCHDOG_MS = 8000;

// ---------- Cover ----------

var cover = document.createElement('div');
cover.id = 'onestore-boot';
cover.innerHTML =
  '<div class="ob-card"><div class="ob-uni">🦄</div><p>날아라 유니콘</p>' +
  '<div class="ob-track"><div class="ob-fill"></div></div></div>';
var style = document.createElement('style');
// Matches the game's pastel title screen instead of flashing a dark panel first.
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
document.head.appendChild(style);
document.body.insertBefore(cover, document.body.firstChild);

var uncovered = false;
var watchdog = setTimeout(uncover, WATCHDOG_MS);

function uncover() {
  if (uncovered) return;
  uncovered = true;
  clearTimeout(watchdog);
  if (cover.parentNode) cover.parentNode.removeChild(cover);
}

function fill(pct) {
  var el = cover.querySelector('.ob-fill');
  if (el) el.style.width = pct + '%';
}

// ---------- Real loading signals ----------

/** The document and every asset it pulls are in. */
var loaded = new Promise(function (resolve) {
  if (document.readyState === 'complete') resolve();
  else window.addEventListener('load', resolve, { once: true });
});

/** The game has built its title screen — the point where it is genuinely playable. */
var titleUp = new Promise(function (resolve) {
  function ready() {
    return document.getElementById('btn-start') && document.querySelector('canvas');
  }
  if (ready()) return resolve();
  var obs = new MutationObserver(function () {
    if (ready()) {
      obs.disconnect();
      resolve();
    }
  });
  obs.observe(document.body, { childList: true, subtree: true });
  // The game builds its screens from markup that is already in the page, so this normally
  // resolves at once; the timeout only stops a hang if the bundle fails to run.
  setTimeout(function () {
    obs.disconnect();
    resolve();
  }, 5000);
});

// ---------- Boot ----------

var sdk = createSDK();

// Lifecycle listeners have to be registered before initializeAsync().
sdk.on('pause', function () {
  // Pausing through the game's own button keeps one code path, and it does nothing
  // unless a round is running.
  var btn = document.getElementById('btn-pause');
  if (btn) btn.click();
});
sdk.on('resume', function () {
  // Left to the player on purpose: dropping straight back into a moving unicorn costs hearts.
  // The game's pause screen is already up with its own resume button.
});
sdk.on('exit', function () {
  // Progress is written to storage as it happens, so there is nothing to flush here.
});
// Must answer synchronously; the app waits 200 ms. false → the app shows its own exit prompt.
sdk.onBackPressed(function () {
  return false;
});

sdk
  .initializeAsync()
  .then(function (info) {
    if (info && info.err) {
      // A plain browser rather than the ONE store app. Expected, not an error.
      console.info('[onestore] running without the SDK:', info.err);
      uncover();
      return null;
    }
    // Only non-zero insets: the stylesheet already falls back to env(safe-area-inset-*), and
    // writing 0px over that would undo the notch padding on a phone the SDK reports nothing for.
    if (info && info.safeArea) {
      var r = document.documentElement.style;
      if (info.safeArea.top > 0) r.setProperty('--safe-top', info.safeArea.top + 'px');
      if (info.safeArea.bottom > 0) r.setProperty('--safe-bottom', info.safeArea.bottom + 'px');
    }
    fill(15);
    sdk.setLoadingProgress(15);
    return loaded
      .then(function () {
        fill(60);
        sdk.setLoadingProgress(60);
        return titleUp;
      })
      .then(function () {
        fill(100);
        sdk.setLoadingProgress(100);
        return sdk.startGameAsync();
      })
      .then(uncover);
  })
  .catch(function (e) {
    console.warn('[onestore] SDK boot failed, playing without it:', e && (e.reason || e.message));
    uncover();
  });
