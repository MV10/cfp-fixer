/*
 * Options page logic. Reads settings, renders toggles and editable rule list,
 * and persists on every change (auto-save; no separate Save button). Content
 * scripts on any open CFP tab re-apply instantly via chrome.storage.onChanged.
 */
(function () {
  "use strict";

  const els = {
    domainEnabled: document.getElementById("domainRestore-enabled"),
    faviconEnabled: document.getElementById("favicons-enabled"),
    refreshEnabled: document.getElementById("refresh-enabled"),
    refreshInterval: document.getElementById("refresh-interval"),
    jsWarning: document.getElementById("js-warning"),
    jsFix: document.getElementById("js-fix"),
    jsFixed: document.getElementById("js-fixed"),
    rules: document.getElementById("rules"),
    addRule: document.getElementById("add-rule"),
    reset: document.getElementById("reset"),
    status: document.getElementById("status"),
    ruleTemplate: document.getElementById("rule-row")
  };

  let statusTimer = null;
  function flash(msg) {
    els.status.textContent = msg;
    clearTimeout(statusTimer);
    statusTimer = setTimeout(() => (els.status.textContent = ""), 1500);
  }

  // ---- Read current UI state into a settings object -----------------------

  function collect() {
    const rules = [];
    els.rules.querySelectorAll(".rule").forEach((row) => {
      rules.push({
        from: row.querySelector(".from").value,
        to: row.querySelector(".to").value
      });
    });
    return {
      domainRestore: { enabled: els.domainEnabled.checked, rules },
      favicons: { enabled: els.faviconEnabled.checked },
      refresh: {
        enabled: els.refreshEnabled.checked,
        // Left raw; withDefaults() coerces to a whole second in [0, 86400].
        intervalSeconds: els.refreshInterval.value
      }
    };
  }

  // Persist. `withDefaults` (in defaults.js) drops blank/invalid rules on save,
  // so half-typed rows don't get written but stay visible for editing.
  async function persist() {
    await window.CFP.save(collect());
    flash("Saved");
  }

  // ---- Render -------------------------------------------------------------

  function addRuleRow(rule) {
    const frag = els.ruleTemplate.content.cloneNode(true);
    const row = frag.querySelector(".rule");
    if (rule) {
      row.querySelector(".from").value = rule.from || "";
      row.querySelector(".to").value = rule.to || "";
    }
    row.querySelector(".from").addEventListener("input", persist);
    row.querySelector(".to").addEventListener("input", persist);
    row.querySelector(".remove").addEventListener("click", () => {
      row.remove();
      persist();
    });
    els.rules.appendChild(row);
  }

  function render(settings) {
    els.domainEnabled.checked = settings.domainRestore.enabled;
    els.faviconEnabled.checked = settings.favicons.enabled;
    els.refreshEnabled.checked = settings.refresh.enabled;
    els.refreshInterval.value = settings.refresh.intervalSeconds;
    els.refreshInterval.disabled = !settings.refresh.enabled;
    els.rules.textContent = "";
    settings.domainRestore.rules.forEach(addRuleRow);
    if (settings.domainRestore.rules.length === 0) addRuleRow(null);
  }

  // ---- Auto-refresh: warn when the site has JavaScript disabled -----------
  // Only this one needs page-level JS to run; the domain and favicon features
  // work in the isolated content-script world regardless. We read the site's JS
  // content setting and show a warning and a one-click fix on the refresh card.

  const CFP_URL = "https://citizenfreepress.com/";

  async function getJsSetting() {
    try {
      const res = await chrome.contentSettings.javascript.get({ primaryUrl: CFP_URL });
      return res && res.setting; // "allow" | "block"
    } catch {
      return null; // API unavailable, don't show a (possibly wrong) warning
    }
  }

  async function refreshJsWarning() {
    const blocked = (await getJsSetting()) === "block";
    els.jsWarning.hidden = !blocked;
    if (blocked) {
      els.jsFix.hidden = false;
      els.jsFixed.hidden = true;
    }
  }

  els.jsFix.addEventListener("click", async () => {
    try {
      for (const host of ["citizenfreepress.com", "www.citizenfreepress.com"]) {
        await chrome.contentSettings.javascript.set({
          primaryPattern: `https://${host}/*`,
          setting: "allow"
        });
      }
      els.jsFix.hidden = true;
      els.jsFixed.hidden = false; // stays visible until the next re-check hides the box
    } catch {
      els.jsFixed.hidden = false;
      els.jsFixed.textContent =
        "Couldn't change it automatically; enable JavaScript for the site in Chrome's site settings.";
    }
  });

  // Re-check when the user returns to this page (they may have toggled the
  // setting elsewhere, e.g. the site's page-info panel).
  window.addEventListener("focus", refreshJsWarning);
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) refreshJsWarning();
  });

  // ---- Wire up ------------------------------------------------------------

  els.domainEnabled.addEventListener("change", persist);
  els.faviconEnabled.addEventListener("change", persist);
  els.refreshEnabled.addEventListener("change", () => {
    els.refreshInterval.disabled = !els.refreshEnabled.checked;
    persist();
  });
  els.refreshInterval.addEventListener("input", persist);
  els.addRule.addEventListener("click", () => addRuleRow(null));
  els.reset.addEventListener("click", async () => {
    render(window.CFP.withDefaults(null));
    await persist();
    flash("Reset to defaults");
  });

  window.CFP.load().then(render);
  refreshJsWarning();
})();
