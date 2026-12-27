# 2026-12-16 · Add to Home Screen (light install), branch `release/2026-12-18-install`

Asked in the day chat (no brief file). Manifest, icons and head tags only: no service worker, no caching or `netlify.toml` change, no game code change.

## Done
- `www/manifest.webmanifest`: name/short_name "Orbit Rush", `id`/`start_url`/`scope` "/", `display` standalone with `display_override` fullscreen, `orientation` portrait (as `AndroidManifest.xml`), theme and background `#2f6bff` (the page's own background and theme-color).
- `www/icons/`: 192, 512, maskable 512, apple-touch-icon 180, favicon 32, all resized from the Play Store icon (`fastlane/metadata/android/en-US/images/icon.png` on the open store-art PR #1 branch). The icon is full-bleed with the orbit and ball inside the maskable safe circle, so the maskable file is the same art.
- `www/index.html` head: manifest, favicon links (tab no longer shows the browser default), apple-touch-icon, mobile-web-app-capable, apple-mobile-web-app-capable, status-bar-style black-translucent, apple-mobile-web-app-title, application-name. Netlify publishes `www/` as committed (no build step), so the tags ship as they are.

## Checks
- `bash tools/check.sh`: pass (layout test ran in Chromium).
- Headless Chromium 158, phone 412×915 (touch, mobile UA) and desktop 1280×800: manifest parsed with no errors, `Page.getInstallabilityErrors` empty, every icon loads at its stated size, all tags present, home screen reached, no console errors, no 4xx/5xx.

## Needs Eugene
- After the merge, on the S24: Chrome menu → Add to Home screen / Install app, open it from the icon (portrait, full screen, Orbit Rush icon). On an iPhone: Safari → Share → Add to Home Screen.
- The icons come from PR #1's art; if that art changes, re-make them from the new icon.

## Playbook
- Light install for any web game: manifest + icons + head tags, checked with `Page.getAppManifest` and `Page.getInstallabilityErrors` over CDP in headless Chromium.
