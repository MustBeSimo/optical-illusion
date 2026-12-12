# Security policy

## Reporting a vulnerability

Please **don't open a public issue** for security problems. Use GitHub's
private reporting instead: the repository's **Security** tab, then
**Report a vulnerability**. You'll get a reply as soon as possible.

## How the app is built to stay safe

This is a static page with no server, no accounts, no analytics and no
third-party scripts.

- **Your files stay on your device.** Images and videos you choose are
  decoded locally in the browser through `blob:` URLs. Nothing is uploaded,
  and the Content Security Policy sets `connect-src 'none'`, so the page
  cannot send data anywhere even if it wanted to.
- **Strict Content Security Policy.** Scripts load only from this site
  (`script-src 'self'`, no inline scripts, no `eval`). The only outside
  requests are the Google Fonts stylesheet and font files.
- **No HTML injection.** Text is drawn onto a canvas, file names are shown
  with `textContent`, and the UI is built with DOM calls, never `innerHTML`.
- **Untrusted inputs are validated.** Settings read back from
  `localStorage` are checked against allowed values and ranges, and uploads
  must be a real image or video type under 500 MB (SVG is refused).
- **No dependencies.** There are no npm packages, so there's no supply chain
  to compromise. The GitHub Actions deploy uses actions pinned to full commit
  SHAs, with least-privilege permissions, and Dependabot keeps them updated.
