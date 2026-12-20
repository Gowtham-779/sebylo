<div align="center">
  <img src="docs/icon-192.png" width="104" alt="Sebylo blue mascot icon">
  <h1>Sebylo</h1>
  <p>Free, local-first HEIC and HEIF image conversion for your laptop and phone.</p>
  <p><a href="https://gowtham-779.github.io/sebylo/"><strong>Open Sebylo in your browser</strong></a> · <a href="https://github.com/Gowtham-779/sebylo/releases">Downloads</a> · <a href="https://github.com/Gowtham-779/sebylo/issues">Feedback</a></p>
</div>

![Sebylo desktop interface](screenshots/sebylo-desktop.png)

Convert HEIC and HEIF photos to **JPG, JPEG, PNG or WebP**. Images are processed on your device and the app can work offline after initial installation or caching. The public browser version is free to use without an account.

## Download and install

Visit the [Releases page](https://github.com/Gowtham-779/sebylo/releases) for the latest public preview and SHA-256 checksums.

| Platform | How to use Sebylo |
| --- | --- |
| Windows 10/11 (x64) | [Download Windows installer](https://github.com/Gowtham-779/sebylo/releases/download/v3.0.0-review.12/Sebylo-Windows-x64.exe) and run setup, or use the browser app. |
| Android 7 and newer | [Download Android APK](https://github.com/Gowtham-779/sebylo/releases/download/v3.0.0-review.12/Sebylo-Android.apk) and install from your Files app, if Android permits. Alternatively use the browser app. |
| macOS | [Open the web app](https://gowtham-779.github.io/sebylo/) in Safari, Chrome or Edge. Install it using the browser menu. |
| iPhone / iPad | [Open the web app](https://gowtham-779.github.io/sebylo/) in Safari, then add it to your Home Screen. |
| Linux | [Open the web app](https://gowtham-779.github.io/sebylo/) in a supported browser. |

**Public preview:** the Windows installer is unsigned. The Android APK is signed with Sebylo's release key, but physical-device Play Protect review is still pending. If Play Protect or another security product blocks installation, leave its protection enabled and use the browser app. Native iPhone installation requires Apple signing. The iOS source and unsigned Xcode archive are provided for developers.

### Windows

1. Download the Windows installer from Releases.
2. Run setup. Install Microsoft .NET Framework 4.8 and Microsoft Edge WebView2 Runtime if prompted.
3. Open Sebylo from the desktop shortcut or Start menu.
4. Add photos, choose an output format, and convert.

### Android

1. Download the Android APK from Releases.
2. Open it in Files or Downloads.
3. Follow Android's normal installation process. Keep Play Protect enabled.
4. Launch Sebylo. For future versions, **Updates** checks public releases without an account or access token. On Android 10+, verified updates are saved in Downloads/Sebylo for installation through Files.

### macOS, iPhone, iPad and Linux

Open [Sebylo](https://gowtham-779.github.io/sebylo/) in a supported browser.

- iPhone/iPad: Safari → Share → Add to Home Screen. Enable **Open as Web App** if offered.
- Android: Chrome menu → Install app / Add to Home screen.
- macOS: Safari → File → Add to Dock (macOS Sonoma or newer), or install from Chrome/Edge.
- Windows/Linux: install from the Chrome/Edge browser menu if available.

After the first successful load, the app caches the required assets. If the browser clears its site data, open the link again. Use Files on mobile to select original HEIC images when the photo picker supplies JPEG copies.

## Features

- Batch HEIC/HEIF conversion to JPG, JPEG, PNG and WebP.
- Output quality, resize and filename suffix controls.
- Preview, progress, cancellation and failed-image retry.
- Individual output downloads, ZIP export, CSV conversion report.
- Destination-folder and auto-save options on supported desktop browsers and Windows.
- Light/dark mode, five color palettes and responsive layout.

## How to convert images

1. Select **Add files** or drag and drop HEIC/HEIF images. Supported desktop browsers can also import folders.
2. Choose the desired output format and optional quality, size and suffix.
3. Select **Convert**.
4. Preview, save individual images or download a ZIP. Use **Report** for the CSV results.

## Privacy and compatibility

Photos remain on your device. Conversion does not require an account or upload. The hosted web version downloads app assets from GitHub Pages, and the Android updater checks public release metadata and downloads updates from GitHub. View [Privacy and security](SECURITY.md) for details.

Originals are preserved. Converted images have EXIF/location metadata removed, and HDR metadata is not carried over. Multi-image HEIF containers convert their primary image. Some uncommon encodings, such as uncompressed HEIF (`unci`), are unsupported and yield a recoverable error. Very large files and batches depend on available memory and browser support.

## Build from source

Clone or download this repository from GitHub. The web app in `docs/` needs no frontend compilation.

### Local web server

From the repository root:

```sh
python3 -m http.server 8000 --bind 127.0.0.1 --directory docs
```

On Windows, use `python` if `python3` is unavailable. Open `http://localhost:8000` in your browser.

### Windows native application

On Windows with NSIS and the .NET Framework build environment:

```powershell
powershell -ExecutionPolicy Bypass -File windows/build.ps1 -Makensis "C:\path\to\makensis.exe"
```

### Android and iOS

See the [mobile build guide](mobile/README.md) for the Capacitor projects, Node/Python/SDK prerequisites and platform-specific build instructions.

### Tests

```sh
npm ci
npx playwright install chromium firefox webkit
npm test
```

The test suite covers cross-browser conversion and offline use plus 23 functional checks. See [TESTING.md](TESTING.md) for review status, known limitations and physical-device test instructions. Native Android and iOS build workflows are available in GitHub Actions.

## Contribute

Bug reports, feature requests and pull requests are welcome. Read [CONTRIBUTING.md](CONTRIBUTING.md). Report security vulnerabilities privately using the [security policy](SECURITY.md).

## License and acknowledgements

The original Sebylo code is available under the [MIT License](LICENSE). The bundled heic-to/libheif decoder uses separate LGPL terms. Its license and exact upstream npm package are included in `docs/`, with upstream source references. JSZip is distributed with its retained license notices. See [Third-party notices](docs/ThirdPartyNotices.txt) for attribution, source and replacement instructions.

The test image is from libheif's publicly available [v1.23.7 test data](https://github.com/strukturag/libheif/tree/v1.23.7/tests/data).

