# Security and privacy

## Report a vulnerability

Please submit sensitive security reports privately through GitHub's **Security → Report a vulnerability** feature for this repository. For ordinary bugs, use the issue tracker. Do not attach private photos, credentials, secrets or personal data.

## Data handling

Sebylo processes images on the device through its local converter. It does not upload source or converted images to a service. The hosted PWA retrieves its application assets from GitHub Pages and caches them locally. User preferences remain on the device. No account, analytics or tracking is required by Sebylo.

The Android update feature checks public GitHub release metadata and, after user consent, downloads the APK. It verifies the release SHA-256 digest, package identity, signing certificate and increasing Android version code. It saves the verified file for standard Android installation through Files. It does not request package-installation permission or a GitHub access token. Previous private-preview token data is cleared locally when the updater is used.

Keep your operating system and browser updated. If Android Play Protect or another security scanner blocks an installer, leave the protection enabled and use the web app.
