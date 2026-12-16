# HerOps demo

Ionic React stakeholder prototype, deployed as a static site on GitHub Pages.
Spec: `../backend/docs/draft/PROTOTYPE.md`.

```bash
npm install
npm run dev          # dev server
npm run typecheck && npm run lint && npm run test:unit
npm run test:e2e     # Playwright (run `npx playwright install` once)
npm run build        # output in dist/
```

Copy `.env.example` to `.env` for local settings.

## Deployment

Pushes to `main` run `.github/workflows/deploy.yml`, which builds with `BASE_PATH=/<repo>/` and publishes `dist/` to GitHub Pages.
One-time setup: repository Settings → Pages → Source: **GitHub Actions**.
Site: https://heroperations.github.io/demo/
