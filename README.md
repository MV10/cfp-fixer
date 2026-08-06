# CFP Fixer

A simple Chromium browser extension to apply user-configurable tweaks to _CitizenFreePress.com_.

Works with all Chromium-based browsers (Brave, Edge, Chrome, etc.)

Get it from the [Chrome Web Store](https://chromewebstore.google.com/detail/cfp-fixer/ohjnpfgnbmllhbnliobomghcoplbdnno).

## Features

* _Domain restoration list_ rewrites link domain names. By default, `xcancel.com` and `twitter.com` are both remapped to `x.com`. The user can modify this list for any domain name. The remainder of the URL is unmodified (so you can't, for example, "fix" links to archive sites.)
 
* _Site icons_ shows each link's target website's icon next to the headline. Icons are pulled from the browser's internal bookmark icon cache. Sites you have never
   visited show a generic browser icon. When a link is rewritten by the domain restoration list, the icon reflects the new target site's icon.

* _Auto-refresh control_ replaces the site's built-in page reload with your own interval. CFP normally self-reloads every 90 seconds; this feature strips the HTTP META-refresh tag and reloads on your chosen interval instead. Alternately, set the interval to `0` to stop auto-refreshing entirely. When the feature is disabled, the site's native refresh is left alone. (This feature requires Javascript; a warning is shown if it is disabled.)

All features are independent toggles and re-apply live when settings change, including any links the site adds dynamically. (CFP doesn't seem to do this today except by full page refresh, but it was easy to handle as a just-in-case capability.)

## Load & test locally

1. Visit `chrome://extensions`, enable Developer mode.
2. Load unpacked and select the repo folder.
3. Open <https://citizenfreepress.com> and verify functionality.
4. Right-click the toolbar icon, choose Options (or the extensions page: Details / Extension options).
5. Verify changes apply to open CFP tabs immediately.

## Privacy

The extension only operates on loaded CFP tabs. It makes no network connections and doesn't collect or store any user data. Settings are maintained in browser-managed storage. Access is limited to `citizenfreepress.com` only.
