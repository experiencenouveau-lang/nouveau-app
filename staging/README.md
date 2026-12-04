# Nouveau app: staging (testing copy)

Testing copy of the app for testers, hosted on GitHub Pages from the `gh-pages` branch. Not the live app; not listed by search engines.

- Address: https://experiencenouveau-lang.github.io/nouveau-app/
- Tester links: add `?t=` and a name, e.g. `https://experiencenouveau-lang.github.io/nouveau-app/?t=amina`. The name is remembered on that tester's browser, used as their simulated sign-up name, and attached to every row in the sheet.
- Tracking: visits, key events and feedback go to the Google Sheet "Nouveau app staging tracker" through the web app address in `config.js`.
- Linking a membership is simulated in this copy (no email is sent).

## Build and publish
`npm run build:staging` builds to `dist-staging/` (includes `config.js` and `.nojekyll`). Publish that folder to the `gh-pages` branch.

## Tracker setup (once)
1. Open the sheet "Nouveau app staging tracker", Extensions > Apps Script, paste `tracker.gs`, save.
2. Run `setup` once and allow the permissions.
3. Deploy > New deployment > Web app. Execute as: Me. Who has access: Anyone. Deploy.
4. Put the `/exec` address in `staging/config.js` and republish.
