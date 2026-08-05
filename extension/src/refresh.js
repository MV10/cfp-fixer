/*
 * CFP Fixer — Feature 3: auto-refresh control (runs at document_start).
 *
 * The site ships <META HTTP-EQUIV="REFRESH" CONTENT="090"> in its <head>, which
 * makes the browser hard-reload the whole page every 90s (the flicker).
 *
 * We can't stop the parser from scheduling that meta before any script runs, so
 * the strategy is: remove the refresh meta as early as possible (which cancels
 * the pending reload in current Chromium) and, when enabled, drive reloads
 * ourselves at the user's chosen interval instead. Interval 0 = never reload.
 * When the feature is disabled we hand control back to the site by re-inserting
 * the native meta.
 */
(function () {
  "use strict";

  const DEBUG = false; // set true to log refresh activity to the page console
  const log = (...a) => DEBUG && console.log("[CFP Fixer] refresh:", ...a);

  const CFP = window.CFP;
  let settings = null;
  let ownTimer = null;
  let observer = null;
  const capturedContent = []; // content= values of stripped native metas

  log("script running at", document.readyState, "CFP present:", !!CFP);

  function isRefreshMeta(node) {
    return (
      node &&
      node.nodeType === 1 &&
      node.tagName === "META" &&
      String(node.getAttribute("http-equiv") || "").toLowerCase() === "refresh"
    );
  }

  function stripMeta(node) {
    const c = node.getAttribute("content");
    if (c != null) capturedContent.push(c);
    node.remove();
    log("stripped native meta refresh, content=", c);
  }

  // Remove any refresh meta already present…
  document
    .querySelectorAll('meta[http-equiv="refresh" i]')
    .forEach(stripMeta);

  // …and keep removing as the parser inserts the rest of <head>.
  observer = new MutationObserver((mutations) => {
    for (const m of mutations) {
      for (const node of m.addedNodes) {
        if (isRefreshMeta(node)) stripMeta(node);
      }
    }
  });
  observer.observe(document.documentElement || document, {
    childList: true,
    subtree: true
  });

  function stopObserving() {
    if (observer) {
      observer.disconnect();
      observer = null;
    }
  }

  function clearOwnTimer() {
    if (ownTimer) {
      clearTimeout(ownTimer);
      ownTimer = null;
    }
  }

  let nativeCancelled = false;

  // Run a callback once the document has finished loading (never before — a
  // pre-load window.stop() would abort the page's own initial load).
  function runAfterLoad(cb) {
    if (document.readyState === "complete") cb();
    else window.addEventListener("load", cb, { once: true });
  }

  // Removing the <meta> doesn't cancel the refresh the parser already scheduled;
  // window.stop() asks the frame to drop its pending scheduled navigation. Must
  // run after load so it doesn't interrupt the initial page load itself.
  function cancelNativeRefresh() {
    if (nativeCancelled) return;
    nativeCancelled = true;
    runAfterLoad(() => {
      try {
        window.stop();
        log("window.stop() called to cancel the native refresh");
      } catch (e) {
        log("window.stop() failed:", e);
      }
    });
  }

  // Put the site's native refresh back (used when the feature is turned off).
  function restoreNative() {
    if (capturedContent.length === 0) return;
    const head = document.head || document.documentElement;
    if (!head) return;
    const meta = document.createElement("meta");
    meta.setAttribute("http-equiv", "refresh");
    meta.setAttribute("content", capturedContent[0]);
    head.appendChild(meta); // JS insertion reschedules the browser's refresh
  }

  function apply() {
    clearOwnTimer();

    if (!settings.refresh.enabled) {
      // Hand control back to the page.
      log("feature OFF — restoring native refresh");
      stopObserving();
      restoreNative();
      return;
    }

    // We own refreshing now: cancel the browser's pending native reload, then
    // drive our own (or none, when the interval is 0).
    const secs = settings.refresh.intervalSeconds;
    log("feature ON — interval:", secs, "seconds");
    cancelNativeRefresh();
    if (secs > 0) {
      ownTimer = setTimeout(() => {
        log("interval elapsed — reloading");
        location.reload();
      }, secs * 1000);
    }
  }

  CFP.load()
    .then((s) => {
      settings = s;
      log("settings loaded:", JSON.stringify(s.refresh));
      apply();
    })
    .catch((err) => log("CFP.load() failed:", err));

  // Metas only appear while <head> is parsing; once parsed we can stop watching
  // (but only when we've decided to keep control — the disabled branch already
  // disconnects before re-inserting the native meta).
  document.addEventListener(
    "DOMContentLoaded",
    () => {
      if (settings && settings.refresh.enabled) stopObserving();
    },
    { once: true }
  );

  // React live to settings changes from the options page.
  // Uses the per-area sync event (settings only ever live in storage.sync).
  // Note: Rider marks addListener as deprecated only because no @types/chrome
  // is installed, so it mis-resolves to the deprecated MediaQueryList.addListener.
  // The chrome.storage event API is current and correct; the flag is a false
  // positive, suppressed below.
  //noinspection JSDeprecatedSymbols
  chrome.storage.sync.onChanged.addListener((changes) => {
    if (!changes[CFP.STORAGE_KEY]) return;
    settings = CFP.withDefaults(changes[CFP.STORAGE_KEY].newValue);
    apply();
  });
})();
