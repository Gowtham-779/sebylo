# Public preview testing

## Completed local checks

| Area | Result |
|---|---|
| Native Windows version 2.3.1 QA | 32 feature checks, 32 independent artifact assertions, 13 original inputs verified |
| Native Windows 2.3.2 branding update | Conversion smoke test, installed payload hashes and shortcuts verified |
| Portable PWA on desktop Chromium at phone viewport | All four conversion formats, output dimensions, ZIP integrity, responsive layout and service-worker offline reload passed |
| Functional suite (`tests/functional.mjs`, Chromium) | 23 checks covering validation, resize, quality, naming, duplicates, filters, ZIP/CSV/single export, preview, cancel/retry, persistence, layout 320-1280 px, offline cache, 30-image batch, updater button hidden in browser. All passed (review.10 QA) |
| Prior review.10 binaries (QA archive) | APK: signed, 3.0.0-review.10, no install permission, web assets matched the pre-QA source, updater classes present. Windows installer: unpacks, Sebylo.exe 2.3.8 x64, web assets matched the pre-QA source except the Android-only Updates button. Neither was run on a device |
| GitHub Actions | Cross-engine and functional suites run on Chromium, Firefox and WebKit as applicable. See the Actions tab for the latest results. |
| Physical macOS, iOS, Android | Awaiting owner review |

## Review checklist

- [ ] Download the Windows installer from the public release; install, open and convert a photo.
- [ ] Open the PWA on a laptop and install it using the browser menu (macOS/Windows).
- [ ] Open the public browser app on your phone and add to the home screen.
- [ ] Test JPG, JPEG, PNG and WebP from real camera images, orientation, resizing, quality and bulk conversion.
- [ ] Test saving a single image, ZIP, preview, cancellation, failed-image retry, and original-file preservation.
- [ ] Confirm settings/colors, legibility, layout and menu interactions on the laptop and mobile device.
- [ ] After the first successful online launch, disconnect and test the PWA offline.
- [ ] Check GitHub Actions browser matrix and resolve any failures before a stable release.

Run both suites locally with `npm install`, `npx playwright install chromium firefox webkit`, then `npm test`.

**Release gates:** Windows publisher signing; owner laptop/phone review; additional clean-machine tests; verification of supported browser versions. Uncompressed HEIF (`unci`) remains unsupported by the bundled decoder and is rejected with a recoverable error.

