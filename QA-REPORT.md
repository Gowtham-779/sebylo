# Sebylo QA Report - supplied review.10 audit

**Historical QA report:** This report describes the supplied QA-v3 package before integration into review.11. The new release is rebuilt and tested separately.

Date: 2026-12-21. Scope: PWA, workers, service worker, Android updater, native build scripts, shipped binaries (`installers/`), docs, CI.

## Summary
- Defects found and fixed in source: **4** (none critical).
- Automated: **23/23 functional checks + original cross-engine smoke test pass (Chromium)**, 0 console errors. Android scaffold script verified (twice, idempotent).
- Binaries inspected: APK and Windows installer are consistent with the source.
- **Not possible here**: rebuilding the APK/EXE, running on devices, Firefox/WebKit, compiling the Android Java (no SDK).

## What changed in this build
Review.10 removes the in-app package installer: verified updates are saved to Downloads/Sebylo (Android 10+) for the standard installer, the `REQUEST_INSTALL_PACKAGES` permission is dropped, CI fails if it reappears, and an `installers/` folder with the APK and Windows setup was added.

## Binary checks
| Item | Result |
|---|---|
| APK signature | Present, RSA 3072 / SHA256, CN=Sebylo Android Review, valid to 2053 |
| APK version | 3.0.0-review.10, package com.sebylo.app |
| APK permissions | INTERNET (+ standard androidx DUMP). **No REQUEST_INSTALL_PACKAGES** - matches the release goal |
| APK contents | Updater strings present; web assets identical to `docs/` (line endings aside); bridge script included, `install.js` tag removed |
| Windows installer | Unpacks; Sebylo.exe x64, version 2.3.8.0, product Sebylo; WebView2 loader/notices and licences included; web assets identical to source except the Android-only Updates button (expected) |
| Checksums | SHA-256 - APK 0f18afd89180544377290182a07d43a23b6f5901c7701acbf87e05f87aa75f82 ; EXE 69d77bd039b465e55c71056ddb28b68388636c0e211d39bf9547c9f467e1593b |

## Defects found and fixed (source)
1. **Updater crash risk** - background threads called `getActivity().runOnUiThread(...)`; `getActivity()` can be null if the user leaves the app mid-check/download. All 5 call sites now use a null-safe `ui()` helper.
2. **Garbled label** - Destination panel showed "Save all downloads a ZIP" in browsers without folder access until a re-render (`docs/app.js`).
3. **Offline launch with query string** - service worker cache lookup was exact-URL; now `ignoreSearch` (`docs/sw.js`; cache `sebylo-v3-10` already covers the change).
4. **Build/docs** - `prepare:android` used `python` while iOS used `python3`; pre-Android-10 note in mobile README wrongly said the browser download was "authenticated" (it relies on the user's GitHub sign-in and is not checksum-verified); added `package-lock.json` and the functional suite to `npm test`.

## Tests performed
- Syntax of all JS/MJS/Python/JSON.
- 23 web functional checks (validation, corrupt files, resize/aspect, formats/MIME, quality, naming + duplicates, mixed batch, filters/search, ZIP, CSV, single save, preview, cancel/retry, persistence/reset, corrupt storage, keyboard, layouts 320-1280 px, service worker, 30-image batch, Updates hidden in browser).
- Original `tests/cross-platform.mjs` (Chromium).
- Android: `npm install`, `prepare:web`, `cap add android`, `configure-native.py` x2: permission absent, versionCode 30010 / 3.0.0-review.10, unit test copied.
- Updater logic (version parsing/comparison) previously verified 11/11 in plain Java; unchanged here.

## Limitations - please read
- **The `installers/` binaries were built BEFORE the fixes above and are therefore unchanged.** The fixes are small, but to ship them rebuild: run `mobile.yml` for the APK (also runs `testReleaseUnitTest`) and `windows/build.ps1` for the installer, increase versionCode if you publish.
- Android Java changes (`ui()` helper) were balance-checked but **not compiled**; the CI workflow will confirm.
- Not run on devices; updater end-to-end (token, download, save to Downloads, installer) needs an Android phone and a real private release.
- Firefox/WebKit covered by CI only. Real camera HEIC photos not available (only the bundled sample).
- Release gates in TESTING.md (Windows signing, Apple signing, owner device review) remain open.
