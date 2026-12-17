# HerOps demo

Ionic React stakeholder prototype, deployed as a static site on GitHub Pages.
Spec: `../backend/docs/draft/PROTOTYPE.md`, superseded where it differs by the Owner-approved prototype design.

`/` is the product homepage and `/app/*` is the operations app. Both use one saved store.
All business changes go through `src/domain/workflow/apply.ts`. Data is fictional and stays in the browser.
`reference/legacy-prototype.html` is the earlier standalone prototype, kept for reference only. It is not built.

```bash
npm install
npm run dev          # dev server
npm run typecheck && npm run lint && npm run test:unit
npm run test:e2e     # Chromium and WebKit, desktop and phone (run `npx playwright install` once)
E2E_PORT=5199 npm run test:e2e   # the same, while a dev server is already open
npm run build        # output in dist/
PAGES=1 npm run test:e2e   # browser tests against a /demo/ build served like GitHub Pages
LIVE_URL=https://heroperations.github.io/demo/ npm run test:e2e   # against the deployed site
```

Copy `.env.example` to `.env` for local settings.

## Homepage screenshots

`public/assets/screens/` holds real captures of the app. Recapture them after a visible change: start `npm run dev`, then `node scripts/capture-screens.mjs http://localhost:5173/`.

## Demonstration assumptions

Estimating rates, the weather forecast, office minutes per step and the request reader are all simulated
or assumed. None of them is verified against real jobs.

## Deployment

Pushes to `main` run `.github/workflows/deploy.yml`, which builds with `BASE_PATH=/<repo>/` and publishes `dist/` to GitHub Pages.
One-time setup: repository Settings → Pages → Source: **GitHub Actions**.
Site: https://heroperations.github.io/demo/
