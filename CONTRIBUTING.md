# Contributing to Sebylo

Thanks for helping improve Sebylo.

- Open an issue for reproducible bugs or proposed changes.
- Include platform, app version, browser or Android version, reproduction steps, expected and observed behavior. Use synthetic or publicly shareable test images.
- Fork the repository, create a branch and submit a focused pull request.
- Run `npm ci`, `npx playwright install chromium firefox webkit`, and `npm test` before submitting.
- For native changes, follow `mobile/README.md` and `windows/build.ps1` instructions. Android release signing secrets are maintained separately from the public code.
- Keep original images intact and preserve offline-first operation.

By contributing, you agree that original contributions are licensed under the repository's MIT license, while third-party components retain their applicable licenses.

Security vulnerabilities should be reported privately under [SECURITY.md](SECURITY.md).
