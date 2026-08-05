/*
 * CFP Fixer - content script.
 *
 * Applies the enabled features to every headline link on citizenfreepress.com,
 * re-applies when the user changes settings, and picks up links that the site
 * adds/replaces after load (it is WordPress-rendered and refreshes columns).
 *
 * Design notes:
 *  - The original href is stashed once in data-cfp-orig so every pass computes
 *    from the pristine URL. This makes toggling a feature OFF cleanly restore
 *    the link, and makes the whole thing idempotent.
 *  - Favicons are derived from the FINAL (post-restore) URL, so a link that was
 *    rewritten xcancel.com -> x.com shows the X icon.
 */
(function () {
  "use strict";

  // The single selector contract with the site. Centralized so a CFP redesign
  // is a one-line fix here.
  const LINK_SELECTOR = "a.headline-link";

  const ORIG_ATTR = "data-cfp-orig"; // pristine href
  const FAVICON_CLASS = "cfp-favicon";

  let settings = null;
  let observer = null;

  // ---- URL helpers --------------------------------------------------------

  function hostKey(hostname) {
    return String(hostname || "").toLowerCase().replace(/^www\./, "");
  }

  // Apply the domain-restore rules to a URL string; returns the (possibly)
  // rewritten string. Never throws on malformed hrefs.
  function restoreDomain(href) {
    if (!settings.domainRestore.enabled) return href;
    let url;
    try {
      url = new URL(href, location.href);
    } catch {
      return href;
    }
    const key = hostKey(url.hostname);
    for (const rule of settings.domainRestore.rules) {
      if (key === rule.from) {
        url.hostname = rule.to;
        return url.toString();
      }
    }
    return href;
  }

  // Chrome-cache favicon URL for a page URL (favicon permission).
  function faviconUrl(pageUrl) {
    const u = new URL(chrome.runtime.getURL("/_favicon/"));
    u.searchParams.set("pageUrl", pageUrl);
    u.searchParams.set("size", "16");
    return u.toString();
  }

  // ---- Per-link processing ------------------------------------------------

  function processLink(a) {
    // Stash pristine href exactly once.
    if (!a.hasAttribute(ORIG_ATTR)) {
      a.setAttribute(ORIG_ATTR, a.getAttribute("href") || "");
    }
    const original = a.getAttribute(ORIG_ATTR);
    if (!original) return;

    // Domain restoration feature.
    const finalHref = restoreDomain(original);
    if (a.getAttribute("href") !== finalHref) {
      a.setAttribute("href", finalHref);
    }

    // Favicon prefix feature. Rebuild from scratch each pass so toggling
    // and rule edits stay consistent.
    const existing = a.previousElementSibling;
    const hasIcon =
      existing && existing.classList && existing.classList.contains(FAVICON_CLASS);

    if (settings.favicons.enabled) {
      const src = faviconUrl(finalHref);
      if (hasIcon) {
        if (existing.getAttribute("src") !== src) existing.setAttribute("src", src);
      } else {
        const img = document.createElement("img");
        img.className = FAVICON_CLASS;
        img.setAttribute("src", src);
        img.setAttribute("alt", "");
        img.setAttribute("aria-hidden", "true");
        img.setAttribute("width", "16");
        img.setAttribute("height", "16");
        a.parentNode.insertBefore(img, a);
      }
    } else if (hasIcon) {
      existing.remove();
    }
  }

  function processAll(root) {
    const scope = root && root.querySelectorAll ? root : document;
    scope.querySelectorAll(LINK_SELECTOR).forEach(processLink);
    // If root itself is a matching link (added directly), handle it too.
    if (root && root.matches && root.matches(LINK_SELECTOR)) processLink(root);
  }

  // ---- Observation --------------------------------------------------------

  function startObserver() {
    if (observer) return;
    observer = new MutationObserver((mutations) => {
      for (const m of mutations) {
        for (const node of m.addedNodes) {
          if (node.nodeType === 1) processAll(node);
        }
      }
    });
    observer.observe(document.body, { childList: true, subtree: true });
  }

  // ---- Boot & live updates ------------------------------------------------

  async function init() {
    settings = await window.CFP.load();
    processAll(document);
    startObserver();
  }

  // Re-apply immediately when the user changes settings in the options page.
  // Uses the per-area sync event (settings only ever live in storage.sync).
  // Note: Rider marks addListener as deprecated only because no @types/chrome
  // is installed, so it mis-resolves to the deprecated MediaQueryList.addListener.
  // The chrome.storage event API is current and correct; the flag is a false
  // positive, suppressed below.
  //noinspection JSDeprecatedSymbols
  chrome.storage.sync.onChanged.addListener((changes) => {
    if (!changes[window.CFP.STORAGE_KEY]) return;
    settings = window.CFP.withDefaults(changes[window.CFP.STORAGE_KEY].newValue);
    processAll(document);
  });

  init();
})();
