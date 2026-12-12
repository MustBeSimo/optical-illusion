# Security policy

## Reporting a vulnerability

Please **don't open a public issue** for security problems. Use GitHub's
private reporting instead: the repository's **Security** tab, then
**Report a vulnerability**. You'll get a reply as soon as possible.

## How the app is built to stay safe

This is a static page with no server, no accounts, no analytics and no
third-party scripts.

- **Local media.** The browser decodes selected files through `blob:` URLs.
  The app stores settings and typed text in local storage when available.
  It does not save selected files or drawings.
- **Content Security Policy.** The source page loads scripts and styles from
  the same origin, uses system fonts and sets `connect-src 'none'`. It
  uses no inline scripts or `eval`.
- **Text handling.** The app draws words on a canvas and displays file names
  with `textContent`. User input is never parsed as HTML.
- **Input validation.** Saved values are checked against known choices and
  slider limits. File selection is limited to supported image and video
  MIME types up to 500 MB. The browser handles decoding errors.
- **Dependencies.** No npm packages are required for the app or its tests.
  GitHub Actions deploy steps use pinned commit SHAs and scoped permissions.
