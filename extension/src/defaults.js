/*
 * Shared configuration surface for CFP Fixer.
 *
 * Loaded first in the content-script list (so it shares the isolated-world
 * global scope with content.js) and also included directly by options.html.
 *
 * Everything is namespaced under `window.CFP` so adding a new feature later is
 * just: add its defaults here, add UI in options.html/options.js, and add a
 * processing step in content.js. No other file needs to know it exists.
 */
(function (global) {
  "use strict";

  // Single storage key holds the whole settings object.
  const STORAGE_KEY = "cfpSettings";

  // Default settings shipped on first run. Users can change all of these.
  const DEFAULTS = {
    // Domain restoration list feature.
    // Each rule rewrites a link's hostname `from` -> `to`, preserving the
    // path/query/hash. Paths line up 1:1 (xcancel is a Nitter fork of X).
    domainRestore: {
      enabled: true,
      rules: [
        { from: "xcancel.com", to: "x.com" },
        { from: "twitter.com", to: "x.com" }
      ]
    },

    // Favicon prefix feature.
    // Icons come from the browser's own favicon cache (favicon permission),
    // so no third-party or per-site network requests are made.
    favicons: {
      enabled: true
    },

    // Auto-refresh control feature.
    // When enabled, we strip the site's own <meta http-equiv="refresh"> and
    // drive reloads ourselves. intervalSeconds 0 = never auto-refresh. The
    // default 90 matches the site's real setting. When disabled, the site's
    // native refresh is left alone.
    refresh: {
      enabled: true,
      intervalSeconds: 90
    }
  };

  const MAX_INTERVAL = 86400; // 24h ceiling on the interval field

  // Coerce an interval to a whole number of seconds in [0, MAX_INTERVAL].
  function normalizeInterval(value, fallback) {
    const n = Math.floor(Number(value));
    if (!Number.isFinite(n) || n < 0) return fallback;
    return Math.min(n, MAX_INTERVAL);
  }

  // Deep-ish merge of stored settings over defaults so new default keys added
  // in a future version appear even for users who saved an older shape.
  function withDefaults(stored) {
    const s = stored && typeof stored === "object" ? stored : {};
    return {
      domainRestore: {
        enabled:
          typeof s.domainRestore?.enabled === "boolean"
            ? s.domainRestore.enabled
            : DEFAULTS.domainRestore.enabled,
        rules: Array.isArray(s.domainRestore?.rules)
          ? s.domainRestore.rules
              .map(normalizeRule)
              .filter(Boolean)
          : DEFAULTS.domainRestore.rules.slice()
      },
      favicons: {
        enabled:
          typeof s.favicons?.enabled === "boolean"
            ? s.favicons.enabled
            : DEFAULTS.favicons.enabled
      },
      refresh: {
        enabled:
          typeof s.refresh?.enabled === "boolean"
            ? s.refresh.enabled
            : DEFAULTS.refresh.enabled,
        intervalSeconds: normalizeInterval(
          s.refresh?.intervalSeconds,
          DEFAULTS.refresh.intervalSeconds
        )
      }
    };
  }

  // Normalize a hostname: lowercase, trim, strip scheme/path/leading "www."
  function normalizeHost(value) {
    if (typeof value !== "string") return "";
    let h = value.trim().toLowerCase();
    if (!h) return "";
    // Tolerate a user pasting a full URL or a leading "*."/"www."
    h = h.replace(/^[a-z]+:\/\//, "").replace(/\/.*$/, "");
    h = h.replace(/^\*\./, "").replace(/^www\./, "");
    return h;
  }

  function normalizeRule(rule) {
    if (!rule) return null;
    const from = normalizeHost(rule.from);
    const to = normalizeHost(rule.to);
    if (!from || !to || from === to) return null;
    return { from, to };
  }

  async function load() {
    const raw = await chrome.storage.sync.get(STORAGE_KEY);
    return withDefaults(raw[STORAGE_KEY]);
  }

  async function save(settings) {
    await chrome.storage.sync.set({ [STORAGE_KEY]: withDefaults(settings) });
  }

  global.CFP = {
    STORAGE_KEY,
    DEFAULTS,
    withDefaults,
    normalizeHost,
    normalizeRule,
    load,
    save
  };
})(typeof window !== "undefined" ? window : globalThis);
