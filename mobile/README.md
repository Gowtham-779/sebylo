# Native mobile applications

The Android and iOS projects share Sebylo's local conversion interface and engine. Capacitor packages the complete web assets inside each app. No hosted preview is required to use the native builds. Original HEIC files stay on the device. Native save dialogs on Android and the iOS share sheet offer export of photos, ZIP archives and reports.

## Android public preview

Download the signed Sebylo-Android.apk from [GitHub Releases](https://github.com/Gowtham-779/sebylo/releases). Android 7 or newer and an up-to-date System WebView are required. Open the APK using Files and follow Android's installation flow. If Play Protect blocks it, use the [browser app](https://gowtham-779.github.io/sebylo/) and report the warning.

### Updates

Tap Updates to check for a newer public release. No GitHub account or token is required. The updater verifies the SHA-256 digest, application ID, signing certificate and increasing Android version code. Android 10 or newer saves the verified APK to Downloads/Sebylo for installation through Files. Older devices open the release download in the browser. Keep Play Protect enabled. Conversion works offline.

Release maintainers must retain the original signing key, increase versionCode, use a supported version tag and publish the signed APK as Sebylo-Android.apk.

## iPhone and iPad

Use the public browser application in Safari and select Share > Add to Home Screen. The unsigned iOS Xcode archive targets iOS 15 or later and requires authorized Apple signing for native installation or TestFlight. See [Apple TestFlight](https://developer.apple.com/testflight/).
## Develop locally

Requirements: Node.js 22+, npm, Python 3 with Pillow, Android SDK 36 and JDK 21 for Android, or macOS with Xcode 26+ and Ruby xcodeproj for iOS.

From this directory:

    npm install
    python -m pip install Pillow==11.3.0
    npm run prepare:android

For iOS on a Mac:

    npm install
    python3 -m pip install Pillow==11.3.0
    gem install xcodeproj
    npm run prepare:ios

Run `npx cap open android` or `npx cap open ios` to open the native project. The generated directories can be regenerated from the tracked source. The manual GitHub Actions workflow builds both mobile targets and signs Android with a review key stored in Actions secrets. iOS signing remains a separate Apple-authorized step.

## Device review checklist

- Install, launch, and confirm Sebylo icon and layout.
- Switch to airplane mode and convert a real camera HEIC to JPG, JPEG, PNG, and WebP.
- Test iOS Files original format selection, Android document picker, duplicate names, corrupt images and cancellation.
- Save single images and ZIPs, confirm outputs open with the expected extension and dimensions, and verify the originals remain intact.
- Review large batches, orientation, rotation, safe areas and dark mode.

The CI builds and browser tests complement physical-device tests. Complete the checklist before publishing to app stores.


